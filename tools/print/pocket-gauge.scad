// Post pocket fit test: three short copies of the fence foot's socket, each
// with a different width along the strip (the post's 16 mm tenon direction),
// the size embossed on a tab. Push a printed post's tenon into each and keep
// the snuggest one that still goes in: set hole[0] in fence-foot.scad to it.
include <lib.scad>
widths = [15.0, 15.4, 15.8];  // along the strip
across = 10 + 2*clr;           // across the strip, as in the fence foot
w = 2.6;                       // wall, as at the foot of the socket
h = 14;
gap = 8;
for (i = [0:len(widths)-1]) {
  ox = widths[i] + 2*w;
  oy = across + 2*w;
  translate([i*(max(widths) + 2*w + gap), 0, 0]) {
    difference() {
      cube([ox, oy, h]);
      translate([w, w, -1]) cube([widths[i], across, h + 2]);
    }
    translate([ox/2 - 13, -16, 0]) cube([26, 16.5, 2]);
    translate([ox/2, -8, 2]) linear_extrude(1.2)
      text(str(widths[i]), size = 6, font = "Liberation Sans:style=Bold", halign = "center", valign = "center");
  }
}
