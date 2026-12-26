// Ground strip, foot of a post: a tray for one paving brick, lying along the
// strip behind it, with a socket for the post at the front. Print as is.
include <lib.scad>
tenon_w = 10;      // the post's tenon, across the strip
tenon_t = 16;      // and along it
post_w = 22;       // the post itself, across the strip (its tenon is centred)
socket_h = 110;
socket_depth = 40;
taper = 20;        // the socket's top narrows over this height on the strip-wise faces
gusset = 25;       // buttresses either side of the socket, along the tray wall
in = tray_inner(1);
out = [in[0] + 2*tray_wall, in[1] + 2*tray_wall];
// Socket block: flush with the post across the strip (Y); along the strip (X)
// the tenon is the post's full thickness, so the block keeps a 2.6 mm wall there,
// narrowing to a 0.7 mm rim at the top so the step to the post is small.
// Along the strip the pocket is 15.3 mm, a tight fit on the printed posts (their
// 16 mm tenon came out thin; the 16.8 mm pocket of test foot v2 wobbled 1.5 mm).
hole = [15.8, tenon_w + 2*clr];
bx = hole[0] + 2*2.6;
bx_top = hole[0] + 2*1.2;            // 1.2 mm wall at the top: two lines with the 0.6 nozzle
yc = out[1] + 5 + tenon_w/2;        // centre of the tenon, as on the printed posts

module block() {
  y0 = out[1] - tray_wall;
  y1 = yc + post_w/2;
  hull() {
    translate([out[0]/2 - bx/2, y0, 0]) cube([bx, y1 - y0, socket_h - taper]);
    translate([out[0]/2 - bx_top/2, y0, 0]) cube([bx_top, y1 - y0, socket_h]);
  }
  // Buttresses tying the socket to the tray wall, so it can't be knocked off.
  for (s = [-1, 1]) {
    x = out[0]/2 + s*bx/2;
    hull() {
      translate([min(x, x + s*gusset), out[1] - tray_wall, 0]) cube([gusset, tray_wall, tray_h]);
      translate([s < 0 ? x - 0.01 : x, out[1] - tray_wall, 0]) cube([0.01, y1 - out[1] + tray_wall, socket_h*0.5]);
    }
  }
}

difference() {
  union() {
    tray(1);
    block();
  }
  translate([out[0]/2 - hole[0]/2, yc - hole[1]/2, socket_h - socket_depth]) cube([hole[0], hole[1], socket_depth + 1]);
}
