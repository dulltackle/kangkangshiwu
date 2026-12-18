export function esc(text) {
  return String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

export function cat(pose = 0) {
  const names = ['坐着', '思考', '举爪', '困惑', '讲解', '庆祝', '趴睡', '抱木勺']
  return `<span class="cat pose-${pose}" role="img" aria-label="星星${names[pose]}" style="background-position:${pose % 4 * 100 / 3}% ${pose < 4 ? 0 : 96}%"></span>`
}

export function meal(i) {
  return `<span class="meal" style="background-position:${[0.8,25.2,49.5,74.1,98.9][i % 5]}% ${[4.6,36,66.7,98.5][Math.floor(i / 5)]}%"></span>`
}

const icons = {
  lab: '<path fill="#fffbe5" d="M11 4h10m-8 0v9L4 26q-1 3 3 3h18q4 0 3-3l-9-13V4"/><path fill="#98dcbf" d="M9 19q4-3 8 0t6 0l5 7q1 3-3 3H7q-4 0-3-3Z"/><path d="M14 23h.1m4 2h.1"/>',
  settings: '<path d="M4 8h24M4 16h24M4 24h24"/><circle cx="12" cy="8" r="4" fill="#ffb85a"/><circle cx="22" cy="16" r="4" fill="#9ed3ae"/><circle cx="10" cy="24" r="4" fill="#ff8b5f"/>',
  home: '<path fill="#ffdc96" d="M6 15v12h20V15"/><path fill="#ff8b5f" d="M2 15 16 3l14 12-2 4L16 9 4 19Z"/><path fill="#bc7950" d="M13 27v-6q3-5 6 0v6Z"/>',
  map: '<rect x="5" y="5" width="22" height="24" rx="4" fill="#f6bb70"/><path fill="#fff8dc" d="M9 10h14v15H9Z"/><rect x="11" y="3" width="10" height="6" rx="2" fill="#9ed3ae"/><path d="M13 15h6m-6 5h4"/>',
  mine: '<path fill="#f5cd91" d="M3 28C4 12 28 12 29 28Z"/><circle cx="16" cy="10" r="7" fill="#fff5da"/><path d="M14 22h4"/>',
  star: '<path fill="#ffc643" d="m16 2 4.7 9 10 1.6-7.4 7 1.6 10L16 25l-9 4.6 1.7-10-7.4-7L11.4 11Z"/><path stroke="#fffbd0" d="m13 15 3-6"/>'
}

export function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 32 32" stroke="#714227" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" fill="none">${icons[name]}</svg>`
}
