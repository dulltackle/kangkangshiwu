function icon(file, size, x, y) {
  return `<span aria-hidden="true" class="pantry-icon" style="background-image:url(assets/${file}.webp);background-size:${size};background-position:${x}% ${y}%"></span>`
}

export function ingredient(i) {
  return icon('ingredients-' + 'abc'[Math.floor(i / 20)], '511.678832% 409.489051%',
    [18, 290, 556, 831, 1108][i % 5] * 100 / 1128, [18, 286, 552, 825][Math.floor(i % 20 / 5)] * 100 / 848)
}

export function equipment(i) {
  return icon('equipment', '400% 200%', i % 4 * 100 / 3, Math.floor(i / 4) * 100)
}

export function bindIngredient(button, plate, select, place) {
  let start, floating
  button.onclick = select
  // 阻止浏览器把快速拖放识别为惯性滚动，吞掉下一次点按。
  button.addEventListener('touchmove', e => {
    if (floating && e.cancelable) e.preventDefault()
  }, { passive: false })
  button.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return
    start = { x: e.clientX, y: e.clientY }
    button.setPointerCapture(e.pointerId)
  }
  button.onpointermove = e => {
    if (!start || !e.isPrimary) return
    if (!floating && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8) return
    if (!floating) {
      floating = button.querySelector('.pantry-icon').cloneNode()
      floating.classList.add('pantry-drag')
      button.after(floating)
    }
    floating.style.left = e.clientX + 'px'
    floating.style.top = e.clientY + 'px'
    plate.classList.toggle('over', plate.contains(document.elementFromPoint(e.clientX, e.clientY)))
  }
  button.onlostpointercapture = button.onpointercancel = () => {
    start = null
    floating?.remove()
    floating = null
    plate.classList.remove('over')
  }
  button.onpointerup = e => {
    if (!floating || !e.isPrimary) return
    const inside = plate.classList.contains('over')
    button.onpointercancel()
    if (inside) place()
  }
}
