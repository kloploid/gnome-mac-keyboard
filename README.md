# Mac-style Keyboard for GNOME

A GNOME Shell extension that makes a Mac keyboard behave the way it does on macOS. It needs no root access, no background daemon and no system files. Turn it off and your previous shortcuts are back.

![The language popup](docs/language-popup.png)

## What it does

| Keys | Action |
|---|---|
| Tap <kbd>Fn</kbd> (the globe key) | Next language, with a popup |
| <kbd>Cmd</kbd>+<kbd>C</kbd> / <kbd>V</kbd> / <kbd>X</kbd> / <kbd>Z</kbd> / <kbd>A</kbd> / <kbd>S</kbd> / <kbd>T</kbd> / <kbd>W</kbd> / <kbd>F</kbd> … | The same as with <kbd>Ctrl</kbd> |
| <kbd>Cmd</kbd>+<kbd>Tab</kbd>, <kbd>Cmd</kbd>+<kbd>`</kbd> | Switch apps, or windows of one app |
| <kbd>Cmd</kbd>+<kbd>Space</kbd> | Overview and search |
| <kbd>Cmd</kbd>+<kbd>Q</kbd> | Close the window |
| <kbd>Cmd</kbd>+<kbd>H</kbd>, <kbd>Cmd</kbd>+<kbd>M</kbd> | Minimize |
| <kbd>Cmd</kbd>+<kbd>←</kbd> / <kbd>→</kbd> | Start or end of the line (text fields only) |
| <kbd>Cmd</kbd>+<kbd>↑</kbd> / <kbd>↓</kbd> | Start or end of the text |
| <kbd>Cmd</kbd>+<kbd>Backspace</kbd> | Delete to the start of the line |
| <kbd>Option</kbd>+<kbd>←</kbd> / <kbd>→</kbd> / <kbd>Backspace</kbd> | Move or delete by word |
| <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>3</kbd> | Screenshot |
| <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>4</kbd> / <kbd>5</kbd> | Screenshot tool |
| <kbd>Cmd</kbd>+<kbd>Ctrl</kbd>+<kbd>Q</kbd> | Lock the screen |
| <kbd>Cmd</kbd>+<kbd>Ctrl</kbd>+<kbd>F</kbd> | Full screen |
| <kbd>Ctrl</kbd>+<kbd>←</kbd> / <kbd>→</kbd> / <kbd>↑</kbd> | Switch workspace, open the overview |

**In terminals** <kbd>Cmd</kbd>+<kbd>C</kbd> copies and <kbd>Ctrl</kbd>+<kbd>C</kbd> still interrupts. <kbd>Cmd</kbd>+<kbd>V</kbd>, <kbd>T</kbd>, <kbd>W</kbd>, <kbd>N</kbd> and <kbd>F</kbd> work as well.

Shortcuts use physical keys, so they work the same in every keyboard layout. Each group can be switched off in the preferences.

## Requirements

- GNOME Shell 51 on Wayland. Other versions have not been tested.
- A keyboard with <kbd>Cmd</kbd> or <kbd>Super</kbd> keys. The language key needs a keyboard that reports <kbd>Fn</kbd> to Linux, as MacBook keyboards do.

## Install

Download the zip from the [latest release](https://github.com/kloploid/gnome-mac-keyboard/releases/latest), then:

```bash
gnome-extensions install --force mac-keyboard@kloploid.github.io.shell-extension.zip
```

Log out and back in, then turn it on:

```bash
gnome-extensions enable mac-keyboard@kloploid.github.io
```

To remove it:

```bash
gnome-extensions uninstall mac-keyboard@kloploid.github.io
```

## Known limits

- <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>←</kbd> / <kbd>→</kbd> selects a word, not the whole line.
- The left <kbd>Option</kbd> key no longer acts as <kbd>Alt</kbd> while "Option Moves by Word" is on: <kbd>Option</kbd>+<kbd>F</kbd> types "f". The right one is not changed.
- <kbd>Super</kbd> shortcuts are not available while "Cmd Shortcuts" is on, because that key is now <kbd>Cmd</kbd>.
- Terminals built into other apps, such as code editors, are not recognised. <kbd>Cmd</kbd>+<kbd>C</kbd> there is <kbd>Ctrl</kbd>+<kbd>C</kbd>.
- <kbd>F13</kbd> to <kbd>F24</kbd> are used internally.
- Layouts that need a fifth level, such as Neo, are not supported.

To add a terminal, read the current list of window classes, then write it back with yours added:

```bash
SCHEMAS=~/.local/share/gnome-shell/extensions/mac-keyboard@kloploid.github.io/schemas
gsettings --schemadir "$SCHEMAS" get org.gnome.shell.extensions.mac-keyboard terminals
gsettings --schemadir "$SCHEMAS" set org.gnome.shell.extensions.mac-keyboard terminals "['org.gnome.Ptyxis', 'my.terminal']"
```

## How it works

An extension cannot release a key that you are holding, so sending <kbd>Ctrl</kbd>+<kbd>C</kbd> while <kbd>Super</kbd> is down does not work. Instead, the extension adds an XKB option in `~/.config/xkb` that makes <kbd>Cmd</kbd> press <kbd>Ctrl</kbd> plus an unused modifier. Apps see an ordinary <kbd>Ctrl</kbd> with no added delay, and GNOME can still tell the two keys apart.

Turning the extension off removes the XKB files, the option and the shortcuts it added. Rules you already have in `~/.config/xkb/rules/evdev` are kept.

## Development

```bash
tests/check.sh    # runs the suites in a separate headless GNOME Shell
./pack.sh         # builds the zip
```

The tests press keys through a virtual keyboard and compare what a GTK window and GNOME receive. They do not touch your session.

## License

GPL-2.0-or-later, the same as GNOME Shell. The language popup is based on its code.

macOS and MacBook are trademarks of Apple Inc. This project is not affiliated with Apple.
