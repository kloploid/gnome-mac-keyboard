// SPDX-License-Identifier: GPL-2.0-or-later
import Adw from 'gi://Adw';
import Gio from 'gi://Gio';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const GROUPS = [
    ['Language', [
        ['language-key', 'Tap Fn to Switch Language', 'A short tap of Fn (the globe key) moves to the next language'],
        ['language-popup', 'Language Popup', 'Show the list of languages on every switch'],
    ]],
    ['Shortcuts', [
        ['command-key', 'Cmd Shortcuts', 'Cmd+C, V, Z, Tab, Space, Q and more'],
        ['option-words', 'Option Moves by Word', 'With the arrow keys and Backspace. The left Option key no longer acts as Alt'],
        ['control-arrows', 'Ctrl with Arrow Keys', 'Switch workspaces and open the overview'],
    ]],
];

export default class MacKeyboardPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage();
        for (const [title, rows] of GROUPS) {
            const group = new Adw.PreferencesGroup({title});
            for (const [key, name, subtitle] of rows) {
                const row = new Adw.SwitchRow({title: name, subtitle});
                settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
                group.add(row);
            }
            page.add(group);
        }
        window.add(page);
    }
}
