// SPDX-License-Identifier: GPL-2.0-or-later
// The language popup that GNOME shows for Super+Space, without grabbing the keyboard.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {MonitorConstraint} from 'resource:///org/gnome/shell/ui/layout.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {getInputSourceManager} from 'resource:///org/gnome/shell/ui/status/keyboard.js';
import {SwitcherList} from 'resource:///org/gnome/shell/ui/switcherPopup.js';

const SHOW_MS = 900;
const FADE_MS = 100;

const LanguageList = GObject.registerClass(
class MacLanguageList extends SwitcherList {
    _init(sources) {
        super._init(true);
        for (const source of sources) {
            const box = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL});
            box.add_child(new St.Bin({
                style_class: 'input-source-switcher-symbol',
                child: new St.Label({
                    text: source.shortName,
                    x_align: Clutter.ActorAlign.CENTER,
                    y_align: Clutter.ActorAlign.CENTER,
                }),
            }));
            const name = new St.Label({
                text: source.displayName,
                x_align: Clutter.ActorAlign.CENTER,
            });
            box.add_child(name);
            const item = this.addItem(box, name);
            item.reactive = false;
            item.remove_style_pseudo_class('insensitive');
        }
    }
});

export class LanguagePopup {
    constructor() {
        this._manager = getInputSourceManager();
        this._manager.connectObject('current-source-changed',
            (manager, oldSource) => this._onChanged(oldSource), this);
    }

    destroy() {
        this._manager.disconnectObject(this);
        this._close();
    }

    _onChanged(oldSource) {
        const current = this._manager.currentSource;
        // No previous source means session start; Super+Space has its own popup.
        if (!oldSource || !current || oldSource === current ||
            this._manager._switcherPopup || Main.sessionMode.isLocked)
            return;

        const sources = Object.values(this._manager.inputSources);
        const index = sources.indexOf(current);
        if (sources.length < 2 || index < 0)
            return;

        // Another tap moves the highlight in the same popup.
        const key = sources.map(s => s.id).join();
        if (this._key !== key || this._closing)
            this._close();
        if (!this._popup)
            this._open(sources, key);
        this._list.highlight(index);
        this._restartTimer();
    }

    _open(sources, key) {
        this._key = key;
        this._list = new LanguageList(sources);
        this._popup = new St.Bin({
            reactive: false,
            child: this._list,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._popup.add_constraint(new MonitorConstraint({
            index: global.display.get_current_monitor(),
        }));
        Main.uiGroup.add_child(this._popup);
        this._popup.get_allocation_box();
    }

    _restartTimer() {
        if (this._timer)
            GLib.source_remove(this._timer);
        this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SHOW_MS, () => {
            this._timer = 0;
            this._closing = true;
            this._popup.ease({
                opacity: 0,
                duration: FADE_MS,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
                onComplete: () => this._close(),
            });
            return GLib.SOURCE_REMOVE;
        });
    }

    _close() {
        if (this._timer)
            GLib.source_remove(this._timer);
        this._timer = 0;
        this._closing = false;
        const popup = this._popup;
        this._popup = this._list = this._key = null;
        popup?.destroy();
    }
}
