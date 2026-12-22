// SPDX-License-Identifier: GPL-2.0-or-later
// A private XKB option in ~/.config/xkb. Cmd presses Ctrl plus Mod3 as a hidden
// marker: apps see a plain Ctrl, while GNOME can tell Cmd from the real Ctrl.
// Two of these modifiers together (Cmd+Ctrl, Cmd+Option) also press Alt.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const BEGIN = '// >>> mac-keyboard@kloploid.github.io';
const END = '// <<< mac-keyboard@kloploid.github.io';
export const OPTIONS = ['mackeyboard:cmd', 'mackeyboard:cmd_option', 'mackeyboard:option'];

const RULES = `${BEGIN}
! option = symbols
  mackeyboard:cmd = +mackeyboard(cmd)
  mackeyboard:cmd_option = +mackeyboard(cmd)+mackeyboard(option)
  mackeyboard:option = +mackeyboard(option)

! option = types
  mackeyboard:cmd = +mackeyboard(mac)
  mackeyboard:cmd_option = +mackeyboard(mac)
  mackeyboard:option = +mackeyboard(mac)
${END}
`;

const TYPES = `xkb_types "mac" {
    type "MAC_MODIFIER" {
        modifiers = Control+Mod3;
        map[Control] = Level2;
        map[Mod3] = Level2;
        map[Control+Mod3] = Level2;
        level_name[Level1] = "Alone";
        level_name[Level2] = "Together";
    };
};
`;

const key = (name, sym, alone, together) =>
    `    replace key <${name}> { type[Group1]="MAC_MODIFIER", symbols[Group1]=[ ${sym}, ${sym} ],
        actions[Group1]=[ SetMods(modifiers=${alone}), SetMods(modifiers=${together}) ] };\n`;

// F13-F24 become spare copies of keys: a key that is physically held down
// cannot be pressed a second time by a virtual keyboard.
const SPARE = `
    // Mod3 is the marker, so layouts that use a fifth level are not supported.
    replace key <LVL5> { [ NoSymbol ] };
    modifier_map None { <LVL5> };
    replace key <ALT> { type="ONE_LEVEL", [ Alt_L ] };
    modifier_map Mod1 { <ALT> };
    replace key <FK13> { type="ONE_LEVEL", [ Left ] };
    replace key <FK14> { type="ONE_LEVEL", [ Right ] };
    replace key <FK15> { type="ONE_LEVEL", [ Up ] };
    replace key <FK16> { type="ONE_LEVEL", [ Down ] };
    replace key <FK17> { type="ONE_LEVEL", [ BackSpace ] };
    replace key <FK18> { type="ONE_LEVEL", [ Delete ] };
    replace key <FK19> { type="ALPHABETIC", [ c, C ] };
    replace key <FK20> { type="ALPHABETIC", [ v, V ] };
    replace key <FK21> { type="ALPHABETIC", [ t, T ] };
    replace key <FK22> { type="ALPHABETIC", [ w, W ] };
    replace key <FK23> { type="ALPHABETIC", [ n, N ] };
    replace key <FK24> { type="ALPHABETIC", [ f, F ] };
`;

const SYMBOLS = `partial modifier_keys
xkb_symbols "cmd" {
${key('LWIN', 'Control_L', 'Control+Mod3', 'Control+Mod3+Mod1')}${key('RWIN', 'Control_R', 'Control+Mod3', 'Control+Mod3+Mod1')}${key('LCTL', 'Control_L', 'Control', 'Control+Mod3+Mod1')}${SPARE}};

partial modifier_keys
xkb_symbols "option" {
${key('LALT', 'VoidSymbol', 'Mod3', 'Control+Mod3+Mod1')}${SPARE}};
`;

const dir = () => GLib.build_filenamev([GLib.get_user_config_dir(), 'xkb']);
const read = path => {
    try {
        return new TextDecoder().decode(GLib.file_get_contents(path)[1]);
    } catch {
        return null;
    }
};

// Returns true if the file changed.
function write(name, text) {
    const path = GLib.build_filenamev([dir(), name]);
    if (read(path) === text)
        return false;
    GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755);
    GLib.file_set_contents(path, text);
    return true;
}

function withoutBlock(text) {
    const start = text.indexOf(BEGIN);
    const end = text.indexOf(END);
    if (start < 0 || end < start)
        return text;
    return text.slice(0, start) + text.slice(end + END.length).replace(/^\n/, '');
}

const INCLUDE = '! include %S/evdev\n';

export function install() {
    const old = read(GLib.build_filenamev([dir(), 'rules', 'evdev']));
    // Keep any rules the user already has.
    const rest = old === null ? INCLUDE : withoutBlock(old);
    return [
        // Our rules go last, or the system ones would override F13-F24.
        write('rules/evdev', `${rest.replace(/\n*$/, '\n')}${RULES}`),
        write('types/mackeyboard', TYPES),
        write('symbols/mackeyboard', SYMBOLS),
    ].some(changed => changed);
}

export function uninstall() {
    const remove = path => {
        try {
            Gio.File.new_for_path(path).delete(null);
        } catch {}  // missing file, or a directory that is not empty
    };
    const path = (...p) => GLib.build_filenamev([dir(), ...p]);
    const rules = read(path('rules', 'evdev'));
    if (rules?.includes(BEGIN)) {
        const rest = withoutBlock(rules);
        if (rest === INCLUDE)
            remove(path('rules', 'evdev'));
        else
            GLib.file_set_contents(path('rules', 'evdev'), rest);
    }
    remove(path('types', 'mackeyboard'));
    remove(path('symbols', 'mackeyboard'));
    ['rules', 'types', 'symbols'].forEach(d => remove(path(d)));
    remove(dir());
}
