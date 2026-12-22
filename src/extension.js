// SPDX-License-Identifier: GPL-2.0-or-later
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {getInputSourceManager} from 'resource:///org/gnome/shell/ui/status/keyboard.js';

import {LanguagePopup} from './popup.js';
import * as Xkb from './xkb.js';

// Holding Fn for longer than this does not switch the language.
const TAP_MS = 300;

// evdev codes. Mac laptops have no right Ctrl and no second Alt;
// F13-F24 are remapped in xkb.js.
const RCTRL = 97, LSHIFT = 42, ALT2 = 196;
const HOME = 102, END = 107, KEY_U = 22;
const LEFT = 183, RIGHT = 184, UP = 185, DOWN = 186, BACKSPACE = 187, DELETE = 188;
const C = 189, V = 190, T = 191, W = 192, N = 193, F = 194;

// Physical keys as GNOME writes them (xkb keycodes), so the layout does not matter.
const K = {
    left: '0x71', right: '0x72', up: '0x6f', down: '0x74', backspace: '0x16', delete: '0x77',
    c: '0x36', v: '0x37', t: '0x1c', w: '0x19', n: '0x39', f: '0x29', z: '0x34', s: '0x27', d: '0x28',
    q: '0x18', h: '0x2b', m: '0x3a', space: '0x41', 3: '0x0c', 4: '0x0d', 5: '0x0e',
};
const CMD = '<Control><Mod3>';
const CMD2 = '<Control><Alt><Mod3>';  // Cmd together with Ctrl or Option
const OPT = '<Mod3>';

const WM = 'org.gnome.desktop.wm.keybindings';
const SHELL = 'org.gnome.shell.keybindings';

// Added to the user's own shortcuts, and removed again on disable.
const COMMAND_BINDINGS = [
    [WM, 'switch-applications', `${CMD}Tab`],
    [WM, 'switch-applications-backward', `<Shift>${CMD}Tab`],
    [WM, 'switch-group', `${CMD}Above_Tab`],
    [WM, 'switch-group-backward', `<Shift>${CMD}Above_Tab`],
    [WM, 'close', `${CMD}${K.q}`],
    [WM, 'minimize', `${CMD}${K.h}`],
    [WM, 'minimize', `${CMD}${K.m}`],
    [WM, 'toggle-fullscreen', `${CMD2}${K.f}`],
    [SHELL, 'toggle-overview', `${CMD}${K.space}`],
    [SHELL, 'screenshot', `<Shift>${CMD}${K[3]}`],
    [SHELL, 'show-screenshot-ui', `<Shift>${CMD}${K[4]}`],
    [SHELL, 'show-screenshot-ui', `<Shift>${CMD}${K[5]}`],
];
const ARROW_BINDINGS = [
    [WM, 'switch-to-workspace-left', `<Control>${K.left}`],
    [WM, 'switch-to-workspace-right', `<Control>${K.right}`],
    [SHELL, 'toggle-overview', `<Control>${K.up}`],
];

function changeBindings(bindings, add) {
    for (const [schema, key, accel] of bindings) {
        const settings = new Gio.Settings({schema_id: schema});
        const old = settings.get_strv(key);
        const rest = old.filter(a => a !== accel);
        if (add && rest.length === old.length)
            settings.set_strv(key, [...old, accel]);
        else if (!add && rest.length !== old.length)
            settings.set_strv(key, rest);
    }
    Gio.Settings.sync();
}

export default class MacKeyboardExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._grabs = new Map();
        const seat = global.stage.context.get_backend().get_default_seat();
        this._keyboard = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);

        global.display.connectObject(
            'accelerator-activated', (d, action) => this._grabs.get(action)?.press?.(),
            'accelerator-deactivated', (d, action) => this._grabs.get(action)?.release?.(),
            'notify::focus-window', () => this._updateTerminal(), this);
        this._settings.connectObject('changed', () => this._apply(), this);
        this._apply();
    }

    disable() {
        global.display.disconnectObject(this);
        this._settings.disconnectObject(this);
        this._reset();
        changeBindings([...COMMAND_BINDINGS, ...ARROW_BINDINGS], false);
        this._setXkbOption(null);
        Xkb.uninstall();
        this._keyboard = null;
        this._grabs = null;
        this._settings = null;
    }

    _reset() {
        for (const action of this._grabs.keys())
            this._ungrab(action);
        this._terminalGrabs = null;
        this._stopFnWatch();
        this._popup?.destroy();
        this._popup = null;
    }

    _apply() {
        this._reset();
        const on = key => this._settings.get_boolean(key);
        const cmd = on('command-key'), option = on('option-words');

        changeBindings(COMMAND_BINDINGS, cmd);
        changeBindings(ARROW_BINDINGS, on('control-arrows'));
        const changed = Xkb.install();
        this._setXkbOption(cmd && option ? 'mackeyboard:cmd_option'
            : cmd ? 'mackeyboard:cmd' : option ? 'mackeyboard:option' : null, changed);

        if (on('language-popup'))
            this._popup = new LanguagePopup();
        if (on('language-key'))
            this._grabFn();
        if (cmd)
            this._grabCommand();
        if (option)
            this._grabOption();
        this._updateTerminal();
    }

    _setXkbOption(option, force = false) {
        const settings = new Gio.Settings({schema_id: 'org.gnome.desktop.input-sources'});
        const old = settings.get_strv('xkb-options');
        const wanted = old.filter(o => !Xkb.OPTIONS.includes(o));
        if (option)
            wanted.push(option);
        // Same option but new files: without this GNOME would keep the old keymap.
        if (force && option && old.includes(option))
            settings.set_strv('xkb-options', wanted.filter(o => o !== option));
        if (force || wanted.join() !== old.join())
            settings.set_strv('xkb-options', wanted);
        Gio.Settings.sync();
    }

    // --- grabbing and sending keys

    _grab(accel, handlers, flags = Meta.KeyBindingFlags.NONE, modes = Shell.ActionMode.NORMAL) {
        const action = global.display.grab_accelerator(accel, flags);
        if (action === Meta.KeyBindingAction.NONE) {
            console.warn(`mac-keyboard: ${accel} is already taken`);
            return null;
        }
        Main.wm.allowKeybinding(Meta.external_binding_name_for_action(action), modes);
        this._grabs.set(action, handlers);
        return action;
    }

    _ungrab(action) {
        global.display.ungrab_accelerator(action);
        Main.wm.allowKeybinding(Meta.external_binding_name_for_action(action), Shell.ActionMode.NONE);
        this._grabs.delete(action);
    }

    // Presses keys on top of the ones held down: modifiers first, the main key last.
    _send(...codes) {
        const time = GLib.get_monotonic_time();
        for (const code of codes)
            this._keyboard.notify_key(time, code, Clutter.KeyState.PRESSED);
        for (const code of codes.reverse())
            this._keyboard.notify_key(time, code, Clutter.KeyState.RELEASED);
    }

    // The same, but as if Cmd were not held. Only works in text fields.
    _type(keyval, code) {
        const im = Main.inputMethod;
        if (!im.currentFocus)
            return false;
        const time = global.get_current_time();
        im.forward_key(keyval, code + 8, 0, time, true);
        im.forward_key(keyval, code + 8, 0, time, false);
        return true;
    }

    _grabCommand() {
        const press = (accel, fn) => this._grab(accel, {press: fn});
        press(`${CMD}${K.left}`, () => this._type(Clutter.KEY_Home, HOME));
        press(`${CMD}${K.right}`, () => this._type(Clutter.KEY_End, END));
        // Cmd already holds Ctrl, and Shift stays pressed by the user.
        for (const shift of ['', '<Shift>']) {
            press(`${shift}${CMD}${K.up}`, () => this._send(HOME));
            press(`${shift}${CMD}${K.down}`, () => this._send(END));
        }
        press(`${CMD}${K.backspace}`, () => this._deleteToLineStart());
        press(`${CMD2}${K.q}`, () => SystemActions.getDefault().activateLockScreen());
    }

    _deleteToLineStart() {
        if (this._isTerminal()) {
            this._send(KEY_U);  // Ctrl+U
            return;
        }
        const im = Main.inputMethod;
        const [text, cursor, anchor] = im.currentFocus ? im.getSurroundingText() : [null];
        if (!text)
            return;
        if (cursor !== anchor) {
            this._type(Clutter.KEY_BackSpace, 14);
            return;
        }
        const before = [...text].slice(0, cursor);
        const count = before.length - (before.lastIndexOf('\n') + 1);
        if (count > 0)
            im.delete_surrounding(-count, count);
        else
            this._type(Clutter.KEY_BackSpace, 14);
    }

    _grabOption() {
        for (const shift of ['', '<Shift>']) {
            for (const [key, code] of [['left', LEFT], ['right', RIGHT], ['up', UP], ['down', DOWN]])
                this._grab(`${shift}${OPT}${K[key]}`, {press: () => this._send(RCTRL, code)});
        }
        this._grab(`${OPT}${K.backspace}`,
            {press: () => this._send(this._isTerminal() ? ALT2 : RCTRL, BACKSPACE)});
        this._grab(`${OPT}${K.delete}`, {press: () => this._send(RCTRL, DELETE)});
    }

    // --- terminals: Cmd+C copies instead of interrupting the command

    _isTerminal() {
        const cls = global.display.focus_window?.get_wm_class();
        return !!cls && this._settings.get_strv('terminals').includes(cls);
    }

    _updateTerminal() {
        const wanted = this._settings.get_boolean('command-key') && this._isTerminal();
        if (wanted === !!this._terminalGrabs)
            return;
        if (!wanted) {
            this._terminalGrabs.forEach(a => this._ungrab(a));
            this._terminalGrabs = null;
            return;
        }
        const shifted = {c: C, v: V, t: T, w: W, n: N, f: F};
        this._terminalGrabs = [
            ...Object.entries(shifted).map(([key, code]) =>
                this._grab(`${CMD}${K[key]}`, {press: () => this._send(LSHIFT, code)})),
            // Otherwise Cmd+Z would suspend the program and Cmd+D would close the shell.
            ...['z', 's', 'd'].map(key => this._grab(`${CMD}${K[key]}`, {})),
        ].filter(a => a !== null);
    }

    // --- Fn (the globe key)

    _grabFn() {
        this._grab('XF86Fn', {
            press: () => this._fnPressed(),
            release: () => this._fnReleased(),
        }, Meta.KeyBindingFlags.TRIGGER_RELEASE | Meta.KeyBindingFlags.IGNORE_AUTOREPEAT,
        Shell.ActionMode.ALL);
    }

    _fnPressed() {
        this._stopFnWatch();
        this._fnTime = GLib.get_monotonic_time();
        // While Fn is held, watch for any other key (Fn+F5, Fn+arrows).
        const idle = global.backend.get_core_idle_monitor();
        let last = idle.get_idletime();
        let pointer = global.get_pointer().join();
        this._fnWatch = GLib.timeout_add(GLib.PRIORITY_HIGH, 10, () => {
            const now = idle.get_idletime();
            const where = global.get_pointer().join();
            if (now < last && where === pointer)
                this._fnTime = 0;
            last = now;
            pointer = where;
            return GLib.SOURCE_CONTINUE;
        });
    }

    _fnReleased() {
        this._stopFnWatch();
        const held = (GLib.get_monotonic_time() - this._fnTime) / 1000;
        if (this._fnTime && held <= TAP_MS)
            this._nextLanguage();
        this._fnTime = 0;
    }

    _stopFnWatch() {
        if (this._fnWatch)
            GLib.source_remove(this._fnWatch);
        this._fnWatch = 0;
    }

    _nextLanguage() {
        const manager = getInputSourceManager();
        const sources = Object.values(manager.inputSources);
        if (sources.length < 2)
            return;
        const next = (sources.indexOf(manager.currentSource) + 1) % sources.length;
        sources[next].activate(true);
    }
}
