/* Lil' Junker for the HIGH trailer: the game's own src/sim and src/render
 * (the session, the world, screen_draw: what src/game/main.c runs on the
 * Playdate), built for the Mac as the game's tools/screens.c is, driven by
 * a pilot instead of buttons and a crank. Built and run by liljunker.mjs;
 * nothing of the game's repo is touched (the binary goes to /tmp).
 *
 *   liljunker search SEED0 SEED1 DEPTH...       a liveliness score for every
 *                                               stretch of every run
 *   liljunker record SEED DEPTH PRE N OUT.bin   PRE frames flown unseen, then
 *                                               N frames written to OUT.bin
 *
 * OUT.bin is pdpreview's --record format: 400 x 240 a frame, a bit a pixel,
 * the first pixel the top bit of the first byte, 1 dark. record prints a
 * line a recorded frame: what happened in it.
 *
 * A run starts as tools/screens.c starts its: session_init on a seed, the
 * depth set (and the next tenders' depth with it), and a few units of ore
 * already in the hold, as a run that got this deep would have; then PRE
 * frames flown before the first one recorded, so everything is moving.
 * Nothing else is staged: the rocks, the pirates and when they come are
 * the game's own, from the seed.
 *
 * The pilot plays as a player does, through the same Input the game reads:
 * the d-pad (-1, 0, 1), the crank's absolute angle, turned at most
 * CRANK_MAX degrees a frame and gaining speed CRANK_ACCEL a frame, and Ⓐ
 * to switch LASER and GUN. Laser on the best rock in reach (keeping to the
 * one it is cutting), under it to catch the ore; the gun, with a lead, on a
 * pirate once one is on the field; out of the way of rocks and shots. */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "render/screen.h"

#define CRANK_MAX 15.0f   /* degrees a frame: a quick hand */
#define CRANK_ACCEL 2.5f
#define SWITCH_COOL 14    /* frames between Ⓐ presses */
#define START_HOLD 8
#define BEST 1840

static Screen SC;
static Raster raster;
static Object objs[VIEW_MAX_OBJECTS];
static Hauler hauler;
static Mesh pirate, rock[6], tender[2], siphon;
static Session S;
static uint8_t bits[52 * SCREEN_H];
static Frame F = { bits, 52 };

static void models(void)
{
	hauler_build(&hauler);
	pirate_build(&pirate);
	tender_build(&tender[0], 0);
	tender_build(&tender[1], 1);
	siphon_build(&siphon);
	Rng rng;
	rng_seed(&rng, 1);
	for (int i = 0; i < 6; i++) {
		mesh_init(&rock[i], 12, 20);
		mesh_rock(&rock[i], 1.0f, 0.35f, &rng);
	}
	Models m = { &hauler, &pirate, rock, 6, tender, &siphon };
	SC.raster = &raster;
	SC.objs = objs;
	SC.models = m;
}

/* ---- the pilot ---- */

typedef struct {
	float crank, speed; /* the crank's angle, and how fast it is turning */
	int cool;           /* frames before Ⓐ again */
	int rock;           /* the rock being cut, -1 none */
	int gun_for;        /* frames in GUN mode */
} Pilot;

static Pilot P;

static float wrap(float d)
{
	while (d > 180.0f)
		d -= 360.0f;
	while (d < -180.0f)
		d += 360.0f;
	return d;
}

static float crank_to(const World* w, float pivot_y, float x, float y)
{
	return atan2f(y - (w->ship.y + pivot_y), x - w->ship.x) * 57.29578f + 90.0f;
}

static int on_field(float y) { return y > 4.0f && y < (float)SIM_H - 10.0f; }

/* The nearest pirate on the field, -1 for none. */
static int pirate_target(const World* w, float range)
{
	int best = -1;
	float bd = range;
	for (int i = 0; i < MAX_PIRATES; i++) {
		const Pirate* p = &w->pirates[i];
		if (!p->alive || !on_field(p->y))
			continue;
		float d = hypotf(p->x - w->ship.x, p->y - w->ship.y);
		if (d < bd) {
			bd = d;
			best = i;
		}
	}
	return best;
}

/* The rock to cut: the one being cut while it lasts; else the best to fly
 * under, near, ahead rather than behind, big and still full of ore. */
static int rock_target(const World* w)
{
	float ox = w->ship.x, oy = w->ship.y + DRILL_PIVOT_Y;
	if (P.rock >= 0) {
		const Rock* r = &w->rocks[P.rock];
		if (r->alive && r->y > 6.0f && r->y < w->ship.y && hypotf(r->x - ox, r->y - oy) - r->r * 0.8f < LASER_REACH - 8.0f)
			return P.rock;
	}
	int best = -1;
	float bs = 1e9f;
	for (int i = 0; i < MAX_ROCKS; i++) {
		const Rock* r = &w->rocks[i];
		if (!r->alive || r->y < 10.0f || r->y > (float)SIM_H - 30.0f)
			continue;
		float d = hypotf(r->x - ox, r->y - oy);
		float turn = fabsf(wrap(crank_to(w, DRILL_PIVOT_Y, r->x, r->y) - P.crank));
		float s = d + turn * 0.3f + (r->y > w->ship.y - 20.0f ? 150.0f : 0.0f) - (float)r->ore * 6.0f - r->r * 3.0f +
		          (r->r < 7.0f ? 80.0f : 0.0f);
		if (s < bs) {
			bs = s;
			best = i;
		}
	}
	return best;
}

static Input pilot(const World* w)
{
	Input in = { 0, 0, 0.0f, 0, 0 };
	const Ship* s = &w->ship;
	if (P.cool > 0)
		P.cool--;

	int pi = pirate_target(w, s->mode == MODE_GUN ? 175.0f : 150.0f);
	Mode want = pi >= 0 ? MODE_GUN : MODE_LASER;
	if (s->mode == MODE_GUN && pi < 0 && P.gun_for < 20)
		want = MODE_GUN; /* not straight back: a beat to see it go */
	P.gun_for = s->mode == MODE_GUN ? P.gun_for + 1 : 0;
	if (want != s->mode && P.cool == 0) {
		in.a = 1;
		P.cool = SWITCH_COOL;
	}

	/* Where to point, and where to be. */
	float goal = P.crank, hx = s->x, hy = 185.0f;
	if (s->mode == MODE_GUN && pi >= 0) {
		const Pirate* p = &w->pirates[pi];
		float tx = p->x, ty = p->y;
		for (int k = 0; k < 3; k++) { /* lead it */
			float t = hypotf(tx - s->x, ty - (s->y + GUN_PIVOT_Y)) / GUN_SPEED;
			tx = p->x + p->vx * t;
			ty = p->y + p->vy * t;
		}
		goal = crank_to(w, GUN_PIVOT_Y, tx, ty);
		hx = p->x + (p->x < s->x ? 20.0f : -20.0f);
		hy = p->y + 85.0f;
		P.rock = -1;
	} else {
		P.rock = rock_target(w);
		if (P.rock >= 0) {
			const Rock* r = &w->rocks[P.rock];
			goal = crank_to(w, DRILL_PIVOT_Y, r->x, r->y);
			hx = r->x;
			hy = r->y + r->r + 32.0f;
		} else {
			goal = 0.0f; /* up the lane, waiting for the next */
		}
		/* loose ore within reach: go and get it */
		float mx = 0.0f, my = 0.0f;
		int n = 0;
		for (int i = 0; i < MAX_MOTES; i++) {
			const Mote* m = &w->motes[i];
			if (m->alive && hypotf(m->x - s->x, m->y - s->y) < 110.0f && on_field(m->y)) {
				mx += m->x;
				my += m->y;
				n++;
			}
		}
		if (n >= 3 && P.rock < 0) {
			hx = mx / (float)n;
			hy = my / (float)n + 20.0f;
		}
	}
	if (hx < 30.0f) /* off the consoles' edges */
		hx = 30.0f;
	if (hx > (float)SIM_W - 30.0f)
		hx = (float)SIM_W - 30.0f;
	if (hy < 140.0f)
		hy = 140.0f;
	if (hy > 205.0f)
		hy = 205.0f;

	/* The crank: toward the goal, as a hand turns it. */
	float d = wrap(goal - P.crank);
	float want_speed = fminf(fabsf(d), fminf(CRANK_MAX, sqrtf(2.0f * CRANK_ACCEL * fabsf(d))));
	if (want_speed > P.speed + CRANK_ACCEL)
		want_speed = P.speed + CRANK_ACCEL;
	P.speed = want_speed;
	P.crank += d > 0.0f ? want_speed : -want_speed;
	if (P.crank < 0.0f)
		P.crank += 360.0f;
	if (P.crank >= 360.0f)
		P.crank -= 360.0f;
	in.crank = P.crank;

	/* Flying: toward home, away from rocks and shots. */
	float vx = (hx - s->x) * 0.06f, vy = (hy - s->y) * 0.06f;
	for (int i = 0; i < MAX_ROCKS; i++) {
		const Rock* r = &w->rocks[i];
		if (!r->alive)
			continue;
		for (int k = 0; k <= 12; k += 4) { /* where it will be */
			float rx = r->x + r->vx * (float)k, ry = r->y + (r->vy) * (float)k;
			float dx = s->x + s->vx * (float)k - rx, dy = s->y + s->vy * (float)k - ry, dd = hypotf(dx, dy);
			float clear = r->r + 20.0f;
			if (dd < clear && dd > 0.0f) {
				vx += dx / dd * (clear - dd) * 0.12f;
				vy += dy / dd * (clear - dd) * 0.12f;
			}
		}
	}
	for (int i = 0; i < MAX_SHOTS; i++) {
		const Shot* t = &w->shots[i];
		if (!t->alive || t->own)
			continue;
		float rx = s->x - t->x, ry = s->y - t->y;
		float sp2 = t->vx * t->vx + t->vy * t->vy, tc = (rx * t->vx + ry * t->vy) / sp2;
		if (tc < 0.0f || tc > 35.0f)
			continue;
		float cx = rx - t->vx * tc, cy = ry - t->vy * tc, miss = hypotf(cx, cy);
		if (miss < 16.0f) { /* sidestep, across its line */
			float px = -t->vy, py = t->vx, pl = hypotf(px, py);
			float side = (cx * px + cy * py) >= 0.0f ? 1.0f : -1.0f;
			vx += px / pl * side * 3.0f;
			vy += py / pl * side * 3.0f;
		}
	}
	if (s->x < 24.0f)
		vx += (24.0f - s->x) * 0.15f;
	if (s->x > (float)SIM_W - 24.0f)
		vx -= (s->x - ((float)SIM_W - 24.0f)) * 0.15f;
	in.dx = (int8_t)(vx > 0.35f ? 1 : vx < -0.35f ? -1 : 0);
	in.dy = (int8_t)(vy > 0.35f ? 1 : vy < -0.35f ? -1 : 0);
	return in;
}

/* ---- a run ---- */

typedef struct {
	int beam, ore, broken, killed, hits, hurt, mode;
	int close;      /* the beam on a rock, short */
	int near_kill;  /* a pirate killed within 110 px */
} Tick;

static void start(uint32_t seed, float depth)
{
	session_init(&S, seed, BEST);
	S.world.depth = depth;
	S.world.tenders.next_at = (floorf(depth / TENDER_EVERY) + 1.0f) * TENDER_EVERY;
	S.world.ship.hold = START_HOLD;
	view_init(&SC.view, 7);
	condition_init(&SC.condition, 0x0C17);
	title_init(&SC.card, &TITLE_CARD, 3);
	memset(&P, 0, sizeof P);
	P.rock = -1;
}

static Tick step(int draw)
{
	World* w = &S.world;
	int hold = w->ship.hold;
	uint8_t was[MAX_PIRATES];
	for (int i = 0; i < MAX_PIRATES; i++)
		was[i] = w->pirates[i].alive;
	Input in = pilot(w);
	session_step(&S, &in, 0);
	condition_step(&SC.condition, w);
	if (draw)
		screen_draw(&SC, &F, &S, 0, 0, NULL);
	Tick t;
	uint32_t e = w->events;
	t.beam = w->beam.on && w->beam.hit;
	t.ore = w->ship.hold - hold > 0 ? w->ship.hold - hold : 0;
	t.broken = (e & EV_ROCK_BROKEN) != 0;
	t.killed = (e & EV_PIRATE_KILLED) != 0;
	t.hits = (e & EV_HIT) != 0;
	t.hurt = (e & (EV_SHIELD_HIT | EV_HULL_HIT | EV_RAMMED)) != 0;
	t.mode = (e & EV_MODE) != 0;
	t.close = t.beam && hypotf(w->beam.x1 - w->beam.x0, w->beam.y1 - w->beam.y0) < 75.0f;
	t.near_kill = 0;
	for (int i = 0; i < MAX_PIRATES; i++)
		if (was[i] && !w->pirates[i].alive && hypotf(w->pirates[i].x - w->ship.x, w->pirates[i].y - w->ship.y) < 110.0f)
			t.near_kill = 1;
	return t;
}

#define CLIP 225   /* 7.5 s */
#define WINDOW 78  /* 2.6 s: the trailer's 2.4 s and a little */
#define RUN 900

static Tick T[RUN];

int main(int argc, char** argv)
{
	if (argc >= 4 && strcmp(argv[1], "search") == 0) {
		models();
		uint32_t s0 = (uint32_t)atoi(argv[2]), s1 = (uint32_t)atoi(argv[3]);
		for (int a = 4; a < argc; a++) {
			float depth = (float)atof(argv[a]);
			for (uint32_t seed = s0; seed <= s1; seed++) {
				start(seed, depth);
				for (int i = 0; i < RUN; i++)
					T[i] = step(0);
				/* every stretch of CLIP frames from i, its first WINDOW the most */
				float best = -1e9f;
				int at = 0;
				for (int i = 60; i + CLIP <= RUN; i += 3) {
					int beam = 0, ore = 0, broken = 0, killed = 0, wkilled = 0, hurt = 0, mode = 0, wmode = 0, wbroken = 0, whits = 0, wclose = 0, wnear = 0, near = 0;
					for (int k = 0; k < CLIP; k++) {
						const Tick* t = &T[i + k];
						if (k < WINDOW) {
							beam += t->beam;
							ore += t->ore;
							wbroken += t->broken;
							wkilled += t->killed;
							wmode += t->mode;
							whits += t->hits;
							wclose += t->close;
							wnear += t->near_kill;
						}
						broken += t->broken;
						killed += t->killed;
						hurt += t->hurt;
						mode += t->mode;
						near += t->near_kill;
					}
					/* lively from its first frames: the beam on a rock at once */
					int first = T[i].beam + T[i + 1].beam + T[i + 2].beam + T[i].hits;
					float sc = 3.0f * (float)beam / WINDOW + 0.25f * (float)(ore > 12 ? 12 : ore) + 1.5f * (float)(wbroken > 2 ? 2 : wbroken) +
					           2.5f * (float)(wkilled > 1 ? 1 : wkilled) + 1.0f * (float)(wmode > 2 ? 2 : wmode) + 2.0f * (float)(killed > 2 ? 2 : killed) +
					           0.5f * (float)(broken > 4 ? 4 : broken) + 0.4f * (float)(mode > 4 ? 4 : mode) + 0.4f * (float)(whits > 6 ? 6 : whits) + 2.0f * (float)wclose / WINDOW + 2.0f * (float)(wnear > 1 ? 1 : wnear) + 1.0f * (float)(near > 2 ? 2 : near) - 2.5f * (float)hurt + (first >= 2 ? 1.0f : -2.0f);
					if (sc > best) {
						best = sc;
						at = i;
					}
				}
				printf("%.2f seed=%u depth=%.0f at=%d hull=%.0f\n", (double)best, seed, (double)depth, at, (double)S.world.ship.hull);
			}
		}
		return 0;
	}
	if (argc == 7 && strcmp(argv[1], "record") == 0) {
		models();
		uint32_t seed = (uint32_t)atoi(argv[2]);
		float depth = (float)atof(argv[3]);
		int pre = atoi(argv[4]), n = atoi(argv[5]);
		FILE* o = fopen(argv[6], "wb");
		if (o == NULL) {
			perror(argv[6]);
			return 1;
		}
		start(seed, depth);
		for (int i = 0; i < pre; i++)
			step(0);
		uint8_t row[SCREEN_W / 8];
		for (int i = 0; i < n; i++) {
			Tick t = step(1);
			for (int y = 0; y < SCREEN_H; y++) {
				for (int b = 0; b < SCREEN_W / 8; b++)
					row[b] = (uint8_t)~bits[y * 52 + b]; /* the Playdate's 1 is white */
				fwrite(row, 1, sizeof row, o);
			}
			const World* w = &S.world;
			printf("%d depth=%.0f mode=%s hold=%d hull=%.0f shield=%.0f beam=%d ore=%d broken=%d killed=%d hit=%d hurt=%d switch=%d\n", i,
			       (double)w->depth, w->ship.mode == MODE_GUN ? "GUN" : "LASER", w->ship.hold, (double)w->ship.hull, (double)w->ship.shield,
			       t.beam, t.ore, t.broken, t.killed, t.hits, t.hurt, t.mode);
		}
		fclose(o);
		/* the bit order, once: pixel (0, 0) is the top bit of byte 0 */
		if (draw_get(&F, 0, 0) != ((bits[0] >> 7) & 1)) {
			fprintf(stderr, "liljunker: the frame's bit order is not the one assumed\n");
			return 1;
		}
		return 0;
	}
	fprintf(stderr, "usage: liljunker search SEED0 SEED1 DEPTH... | record SEED DEPTH PRE N OUT.bin\n");
	return 2;
}
