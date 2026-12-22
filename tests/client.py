import gi,sys; gi.require_version('Gtk','4.0')
from gi.repository import Gtk,Gdk,GLib
def act(app):
    w=Gtk.ApplicationWindow(application=app,title='lab'); c=Gtk.EventControllerKey(propagation_phase=Gtk.PropagationPhase.CAPTURE)
    N=('SHIFT_MASK','CONTROL_MASK','ALT_MASK','SUPER_MASK')
    f=lambda d:(lambda ctl,v,code,st: print('CLIENT',d,Gdk.keyval_name(v),code,[m[:-5] for m in N if st&getattr(Gdk.ModifierType,m)],flush=True) and False)
    c.connect('key-pressed',f('down')); c.connect('key-released',f('up')); w.add_controller(c)
    t=Gtk.TextView(); t.get_buffer().set_text('one two three\nfour five six'); w.set_child(t); b=t.get_buffer(); b.place_cursor(b.get_end_iter())
    b.connect('notify::cursor-position',lambda *a:print('CLIENT cursor',b.props.cursor_position,'sel',b.props.has_selection,flush=True))
    b.connect('changed',lambda *a:print('CLIENT text',repr(b.props.text),flush=True))
    w.present(); t.grab_focus(); w.connect('notify::is-active',lambda *a:print('ACTIVE',w.is_active(),flush=True))
a=Gtk.Application(application_id=sys.argv[1]); a.connect('activate',act); a.run([])
