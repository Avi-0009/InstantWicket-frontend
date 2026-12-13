export function segmentStops(values: number[]) {
  const total = values.reduce((sum, value) => sum + value, 0);
  let offset = 0;
  return values.map((value) => {
    const size = total > 0 ? value / total * 100 : 0;
    const start = offset;
    offset += size;
    return {start, size};
  });
}
