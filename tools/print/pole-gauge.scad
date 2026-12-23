// Pole fit test: four short rings in a row, each with a different hole, the
// hole size embossed on its tab. Slide them over the tree pole and keep the
// size of the snuggest one that still slides: set pole_d so that
// pole_d + 2*clr + 0.4 equals that hole, in tree-crown.scad and tree-star-holder.scad.
include <lib.scad>
holes = [34.8, 35.2, 35.6, 36.0];
h = 8;       // ring height
w = 4;       // ring wall
gap = 4;     // between rings
od = max(holes) + 2*w;
for (i = [0:len(holes)-1]) translate([i*(od + gap), 0, 0]) {
  difference() {
    union() {
      cylinder(d = holes[i] + 2*w, h = h);
      translate([-9, -(holes[i]/2 + w + 9), 0]) cube([18, 12, 2]);
    }
    translate([0, 0, -1]) cylinder(d = holes[i], h = h + 2);
  }
  translate([0, -(holes[i]/2 + w + 3), 2]) linear_extrude(0.8)
    text(str(holes[i]), size = 4, halign = "center", valign = "center");
}
