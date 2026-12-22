// SPDX-License-Identifier: GPL-2.0-or-later
// Presses keys for the user and logs what happened in GNOME.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';
import {getInputSourceManager} from 'resource:///org/gnome/shell/ui/status/keyboard.js';
const say = s => console.log(`T| ${s}`);
const sleep = ms => new Promise(r => GLib.timeout_add(0, ms, () => { r(); return false; }));
const CODES = {cmd: 125, rcmd: 126, opt: 56, ctrl: 29, shift: 42, fn: 464, left: 105, right: 106, up: 103, down: 108, backspace: 14, delete: 111,
    a: 30, c: 46, v: 47, x: 45, z: 44, t: 20, w: 17, n: 49, f: 33, s: 31, d: 32, q: 16, h: 35, m: 50, l: 38, space: 57, tab: 15, grave: 41, 3: 4, 4: 5, f5: 63, ralt: 100};
export default class Driver extends Extension {
    enable() {
        this.hw = global.stage.context.get_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
        Main.overview.connect('showing', () => say('SHELL overview'));
        getInputSourceManager().connect('current-source-changed', () => say(`SHELL lang ${getInputSourceManager().currentSource?.shortName}`));
        Main.screenshotUI.connect('notify::visible', () => { if (Main.screenshotUI.visible) say('SHELL screenshot-ui'); });
        global.window_manager.connect('minimize', () => say('SHELL minimize'));
        global.window_manager.connect('switch-workspace', (w, a, b) => say(`SHELL workspace ${a}->${b}`));
        global.display.connect('window-created', (d, w) => {
            w.connect('unmanaged', () => say('SHELL window closed'));
            say(`WINDOW ${w.title} ${w.get_wm_class()}`); w.connect('notify::title', () => { if (w.title?.startsWith('lab ')) say(`PAGE ${w.title.slice(4)}`); });
        });
        SystemActions.getDefault().activateLockScreen = () => say('SHELL lock');
    }
    disable() {}
    key(name, down) { this.hw.notify_key(GLib.get_monotonic_time(), CODES[name], down ? 1 : 0); }
    async focus() {
        for (let i = 0; i < 80; i++) {
            const w = global.get_window_actors().map(a => a.meta_window).find(w => w.title?.startsWith('lab'));
            if (Main.screenshotUI.visible) Main.screenshotUI.close(true);
            else if (Main.overview.visible) Main.overview.hide();
            else if (w?.minimized) w.unminimize();
            else if (w && global.display.focus_window !== w) w.activate(global.get_current_time());
            else if (w && !global.stage.key_focus && i > 2) break;
            if (i > 6 && global.stage.key_focus && !Main.overview.visible) global.stage.set_key_focus(null);
            await sleep(60);
        }
        await sleep(120);
    }
    async run(list) {
        await sleep(600);
        for (const combo of list) {
            const [spec, hold] = combo.split('@');
            await this.focus();
            say(`> ${combo}`);
            const keys = spec.split('+');
            const last = keys.pop();
            for (const k of keys) { this.key(k, true); await sleep(15); }
            for (const k of last.split(',')) { this.key(k, true); await sleep(+(hold || 40)); this.key(k, false); await sleep(25); }
            if (Main.uiGroup.get_children().some(c => c.style_class?.includes('switcher-popup'))) say('SHELL switcher');
            for (const k of keys.reverse()) { this.key(k, false); await sleep(10); }
            await sleep(170);
            if (combo.endsWith('+f') && global.display.focus_window) say(`fullscreen=${global.display.focus_window.is_fullscreen()}`);
            if (combo.includes('tab') || combo.includes('grave')) await sleep(100);
        }
        say('> END');
    }
}
