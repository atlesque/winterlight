// Pole fit test: four short rings in a row, each with a different hole, the
// hole size embossed on its tab. Slide them over the tree pole and keep the
// size of the snuggest one that still slides: set pole_d so that
// pole_d + 2*clr + 0.4 equals that hole, in tree-crown.scad and tree-star-holder.scad.
include <lib.scad>
holes = [34.0, 34.2, 34.4, 34.6];
h = 8;       // ring height
w = 4;       // ring wall
gap = 4;     // between rings
od = max(holes) + 2*w;
for (i = [0:len(holes)-1]) translate([i*(od + gap), 0, 0]) {
  difference() {
    union() {
      cylinder(d = holes[i] + 2*w, h = h);
      translate([-13, -(holes[i]/2 + w + 13), 0]) cube([26, 16, 2]);
    }
    translate([0, 0, -1]) cylinder(d = holes[i], h = h + 2);
  }
  translate([0, -(holes[i]/2 + w + 6), 2]) linear_extrude(1.2)
    text(str(holes[i]*10/10), size = 6, font = "Liberation Sans:style=Bold", halign = "center", valign = "center");
}
