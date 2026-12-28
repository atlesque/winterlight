// Candy cane base for one paving brick. The brick runs front to back behind
// the cane; the slot block stands outside the tray's front wall, so a second
// brick can be stacked on the first. The bottom of the cane's coro stem drops
// into the slot; drill the coro through the two holes and tie it. Tie the cane
// to the nearest ground strip post as well. Print as is, tray down, no supports.
include <lib.scad>
coro_t = 3;
bar_t = 2;                    // the 15 × 2 mm aluminium stiffener behind the stem
slot = coro_t + bar_t + 0.6;
slot_depth = 50;
blk_h = brick_h + 35;         // top of the slot block above the bed, as on the 2-brick base
blk_t = 16;                   // block thickness front to back at the top
blk_t0 = 24;                  // ... and at the bed, for a wider footing
blk_w = 60;                   // block width at the top, across the strip
blk_w0 = 84;                  // ... and at the bed
in = tray_inner(1);
out = [in[0] + 2*tray_wall, in[1] + 2*tray_wall];
x0 = blk_t0;                  // the tray starts behind the block's footing

module block() {
  hull() {
    translate([0, 0, 0]) translate([0, out[1]/2 - blk_w0/2, 0]) cube([blk_t0 + tray_wall, blk_w0, 0.01]);
    translate([blk_t0 - blk_t, out[1]/2 - blk_w/2, blk_h - 0.01]) cube([blk_t + tray_wall, blk_w, 0.01]);
  }
}

difference() {
  union() {
    translate([x0, 0, 0]) tray(1);
    block();
  }
  // Slot: plane across the strip, open at both sides.
  translate([blk_t0 - blk_t/2 - slot/2, -1, blk_h - slot_depth]) cube([slot, out[1] + 2, slot_depth + 1]);
  // Tie holes through the slot, front to back.
  for (y = [out[1]/2 - 14, out[1]/2 + 14])
    translate([blk_t0 - blk_t/2, y, blk_h - slot_depth/2]) rotate([0, 90, 0]) cylinder(d = tie_d, h = blk_t0 + 2, center = true);
  // Keep the tray's inside clear for the brick.
  translate([x0 + tray_wall, tray_wall, tray_floor]) cube([in[0], in[1], blk_h]);
}
