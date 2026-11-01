// облегчённый режим: телефоны, слабые устройства, «уменьшить анимацию».
// Подключается в <head> без defer, первым скриптом — класс html.lite ставится до первой отрисовки.
(function () {
  var m = function (q) { return window.matchMedia && matchMedia(q).matches; };
  var weak = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || (navigator.deviceMemory && navigator.deviceMemory <= 4);
  var touch = m('(pointer: coarse)') || innerWidth <= 820;
  var reduced = m('(prefers-reduced-motion: reduce)');
  window.NV = { touch: touch, lite: touch || weak || reduced, reduced: reduced };
  if (NV.lite) document.documentElement.classList.add('lite');
  if (touch) document.documentElement.classList.add('touch');
})();
