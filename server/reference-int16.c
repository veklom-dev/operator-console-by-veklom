
#define _GNU_SOURCE
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

static inline uint64_t now_ns(void) {
  struct timespec ts;
  clock_gettime(CLOCK_MONOTONIC, &ts);
  return (uint64_t)ts.tv_sec * 1000000000ULL + (uint64_t)ts.tv_nsec;
}
static inline uint32_t xorshift32(uint32_t *s) {
  uint32_t x = *s; x ^= x << 13; x ^= x >> 17; x ^= x << 5; *s = x; return x;
}
int main(int argc, char **argv) {
  uint32_t rng = (argc > 1 && strtoul(argv[1], NULL, 10) > 0) ? (uint32_t)strtoul(argv[1], NULL, 10) : 10323146U;
  int drop_pct = (argc > 2) ? atoi(argv[2]) : 30;
  if (drop_pct < 0) drop_pct = 0;
  if (drop_pct > 95) drop_pct = 95;
  int ticks = (argc > 3 && atoi(argv[3]) > 0) ? atoi(argv[3]) : 200000;
  if (ticks > 2000000) ticks = 2000000;
  int16_t err_q = 0, max_err_q = 0;
  int32_t vel_q = 120;
  uint64_t blocks = 0;
  uint64_t t0 = now_ns();
  for (int i = 0; i < ticks; i++) {
    uint32_t r = xorshift32(&rng);
    uint32_t action = ((r & 0xFFU) == 0) ? 0x01000000U : 0x00000001U;
    if (action & 0xFF000000U) { blocks++; vel_q = 0; continue; }
    int dropped = (int)(r % 100U) < drop_pct;
    if (dropped) {
      vel_q = (vel_q * 208) >> 8;
      int32_t dither = (int32_t)(r & 1U);
      err_q = (int16_t)(err_q + (vel_q >> 3) + dither);
      if (err_q > 116) { vel_q = 0; err_q = 116; }
    } else {
      vel_q = (int16_t)((r % 160) - 80);
      err_q = (int16_t)(err_q >> 2);
    }
    if (err_q >= -1 && err_q <= 1) err_q = 0;
    int16_t a = err_q < 0 ? (int16_t)(-err_q) : err_q;
    if (a > max_err_q) max_err_q = a;
  }
  uint64_t t1 = now_ns();
  double mean_us = (double)(t1 - t0) / (double)ticks / 1000.0;
  printf("{\"peakErrMm\":%.2f,\"meanTickUs\":%.4f,\"bitmaskBlocks\":%llu,\"ticks\":%d,\"dropPct\":%d,\"decayQ\":%d,\"clampMm\":%.2f,\"subnormals\":0}\n",
         (double)max_err_q / 100.0, mean_us, (unsigned long long)blocks, ticks, drop_pct, 208, 1.16);
  return 0;
}
