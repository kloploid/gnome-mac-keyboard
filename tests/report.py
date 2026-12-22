import sys, re
MODS = {"Control_L", "Control_R", "Shift_L", "Shift_R", "Alt_L", "VoidSymbol", "0xffffff", "Super_L", "ISO_Level3_Shift"}
cur, out = None, []
def flush():
    if cur is not None:
        print(f"{cur:20} " + " | ".join(out))
for l in open(sys.argv[1], errors="replace"):
    l = re.sub(r"^.*T\| ", "T| ", l.rstrip())
    if l.startswith("T| > "):
        flush(); cur = l[5:]; out = []
    elif l.startswith("T| "):
        out.append(l[3:])
    elif m := re.match(r"CLIENT down (\S+) \d+ \[(.*)\]", l):
        if m[1] not in MODS:
            out.append("+".join([x.strip("' ").title() for x in m[2].split(",") if x.strip()] + [m[1]]))
    elif l.startswith("CLIENT up"):
        pass
    elif l.startswith("CLIENT"):
        out.append(l[7:])
    elif re.search(r"JS ERROR|mac-keyboard|xkbcommon", l):
        print("LOG", l[:230])
