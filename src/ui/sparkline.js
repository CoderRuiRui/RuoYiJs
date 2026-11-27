const SVG_NS = 'http://www.w3.org/2000/svg';

export function createSparkline({ values = [], width = 260, height = 64, color = '#0969da', fill = true } = {}) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('class', 'sparkline');
  svg.setAttribute('aria-hidden', 'true');
  const numbers = values.map(Number).filter(Number.isFinite);
  if (!numbers.length) return svg;
  const min = Math.min(...numbers);
  const max = Math.max(...numbers);
  const range = max - min || 1;
  const points = numbers.map((value, index) => {
    const x = numbers.length === 1 ? width / 2 : (index / (numbers.length - 1)) * (width - 4) + 2;
    const y = height - 4 - ((value - min) / range) * (height - 8);
    return [x, y];
  });
  if (fill) {
    const area = document.createElementNS(SVG_NS, 'path');
    area.setAttribute('d', `M ${points[0][0]} ${height - 2} L ${points.map(([x, y]) => `${x} ${y}`).join(' L ')} L ${points.at(-1)[0]} ${height - 2} Z`);
    area.setAttribute('fill', color);
    area.setAttribute('opacity', '.08');
    svg.append(area);
  }
  const line = document.createElementNS(SVG_NS, 'polyline');
  line.setAttribute('points', points.map(([x, y]) => `${x},${y}`).join(' '));
  line.setAttribute('fill', 'none');
  line.setAttribute('stroke', color);
  line.setAttribute('stroke-width', '2');
  line.setAttribute('stroke-linejoin', 'round');
  line.setAttribute('stroke-linecap', 'round');
  svg.append(line);
  return svg;
}
