/** Lo que un navegador tiene y jsdom no, y Vuetify necesita. Se carga antes de cada fichero de pruebas. */
window.__RECETAS_CONFIG__ = { apiUrl: 'http://api.test', clientId: 'web' }

class ResizeObserverStub implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
window.ResizeObserver ??= ResizeObserverStub
window.visualViewport ??= Object.assign(new EventTarget(), {
  ...{ width: 1024, height: 768, scale: 1, offsetLeft: 0, offsetTop: 0, pageLeft: 0, pageTop: 0 },
  ...{ onresize: null, onscroll: null, onscrollend: null },
}) as VisualViewport

// El de jsdom es inglés; las pruebas leen los textos en español
Object.defineProperty(navigator, 'language', { value: 'es-ES', configurable: true })
