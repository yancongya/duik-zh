// Vue owns a dimensionally complete shell; the character takes over on mount.
// Keep the copied parent's scroll choreography and avoid post-hydration DOM replacement.
import {a as element} from './entry.d2ea4a745e1ba64aecc76bbf680458929795d2d8.js';
import {heroStageMarkup} from '/duik-landing-content.js';
const slot = {
  name: 'DuikInteractiveSlot',
  mounted() {
    import('/duik-landing.js').then(module => {
      if (!this.$el.isConnected) return;
      this.disposeDuik = module.mountSlot(this.$el);
    }).catch(error => {
      const host=this.$el;
      if(!host?.isConnected)return;
      const stage=host.querySelector('.duik-character-stage');
      if(!stage)return;
      stage.dataset.rigState='error';
      const poster=document.createElement('img');
      poster.src='/riglab-project/source-optimized-v1.png';poster.alt='已确认角色的静态原图，交互暂不可用';
      stage.querySelector('.duik-rig-viewport').replaceChildren(poster);
      stage.querySelector('[data-rig-status]').textContent='角色加载失败，请刷新或阅读中文指南。';
      console.error(error);
    });
  },
  beforeUnmount() { this.disposeDuik?.(); },
  render() { return element('div', {class: 'duik-input-slot',innerHTML:heroStageMarkup}); },
};
export {slot as _};
