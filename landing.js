// landing.js - GSAP animations for the Anihan Market landing page.
// Plain script (not a module). Needs gsap + ScrollTrigger loaded first.
// If GSAP fails to load (offline), the page simply stays static and fully visible.
(function () {
  const landing = document.getElementById('landingPage');
  if (!landing) return;

  // "Sumali Bilang Farmer" button works even without GSAP
  document.getElementById('farmerJoinBtn')?.addEventListener('click', () => {
    document.getElementById('registerDialog')?.showModal();
    document.querySelector('input[name="regRole"][value="farmer"]')?.click();
  });

  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);

  const q = (sel, root = landing) => root.querySelector(sel);
  const qa = (sel, root = landing) => Array.from(root.querySelectorAll(sel));

  const mm = gsap.matchMedia();

  mm.add(
    {
      reduce: '(prefers-reduced-motion: reduce)',
      desktop: '(min-width: 900px) and (prefers-reduced-motion: no-preference)',
      mobile: '(max-width: 899px) and (prefers-reduced-motion: no-preference)'
    },
    (ctx) => {
      const { reduce, desktop } = ctx.conditions;
      if (reduce) return; // respect reduced-motion: leave everything static

      // ---------- NAV + HERO INTRO ----------
      const intro = gsap.timeline({ defaults: { ease: 'power3.out' } });
      intro
        .from('.landing-nav', { y: -40, opacity: 0, duration: 0.7 })
        .from('.hero-bg img', { scale: 1.25, duration: 2.2, ease: 'power2.out' }, 0)
        .from('.landing-hero-badge', { y: 20, opacity: 0, duration: 0.6 }, 0.25)
        .from('.hero-line > *', { yPercent: 115, duration: 0.95, stagger: 0.14 }, 0.35)
        .from('.landing-hero-subtitle', { y: 24, opacity: 0, duration: 0.7 }, 0.9)
        .from('.landing-hero-ctas .cta-button', { y: 24, opacity: 0, duration: 0.6, stagger: 0.1 }, 1.0)
        .from('.landing-trust-strip span', { y: 14, opacity: 0, duration: 0.5, stagger: 0.08 }, 1.2)
        .from('.hero-chip', { scale: 0.6, opacity: 0, duration: 0.7, stagger: 0.15, ease: 'back.out(2)' }, 1.1);

      // Floating hero chips
      qa('.hero-chip').forEach((chip, i) => {
        gsap.to(chip, {
          y: i % 2 ? 14 : -14,
          x: i === 1 ? -10 : 10,
          duration: 2.6 + i * 0.5,
          ease: 'sine.inOut',
          yoyo: true,
          repeat: -1
        });
      });

      // Hero parallax on scroll
      gsap.to('.hero-bg img', {
        yPercent: 18,
        ease: 'none',
        scrollTrigger: { trigger: '.landing-hero', start: 'top top', end: 'bottom top', scrub: true }
      });
      gsap.to('.landing-hero-content', {
        y: -50,
        opacity: 0.2,
        ease: 'none',
        scrollTrigger: { trigger: '.landing-hero', start: 'center top', end: 'bottom top', scrub: true }
      });

      // ---------- MARQUEE ----------
      const marquee = gsap.to('.marquee-track', { xPercent: -50, duration: 32, ease: 'none', repeat: -1 });
      q('.marquee')?.addEventListener('mouseenter', () => gsap.to(marquee, { timeScale: 0.25, duration: 0.5 }));
      q('.marquee')?.addEventListener('mouseleave', () => gsap.to(marquee, { timeScale: 1, duration: 0.5 }));
      // Speeds up a bit while scrolling
      ScrollTrigger.create({
        start: 0,
        end: 'max',
        onUpdate: (self) => {
          const v = Math.min(Math.abs(self.getVelocity()) / 1200, 4);
          gsap.to(marquee, { timeScale: 1 + v, duration: 0.3, overwrite: true });
          gsap.to(marquee, { timeScale: 1, duration: 1.2, delay: 0.3, overwrite: false });
        }
      });

      // ---------- FARMERS GALLERY ----------
      const pin = q('.farmers-pin');
      const track = q('.farmers-track');
      if (pin && track) {
        if (desktop) {
          const dist = () => Math.max(0, track.scrollWidth - pin.clientWidth + 80);
          const hscroll = gsap.to(track, {
            x: () => -dist(),
            ease: 'none',
            scrollTrigger: {
              trigger: pin,
              pin: true,
              scrub: 0.8,
              start: 'top top',
              end: () => '+=' + dist(),
              invalidateOnRefresh: true,
              anticipatePin: 1
            }
          });
          gsap.to('.farmers-progress span', {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: { trigger: pin, start: 'top top', end: () => '+=' + dist(), scrub: true, invalidateOnRefresh: true }
          });
          // Image parallax inside each card while the track slides
          qa('.fm-card img').forEach((img) => {
            gsap.fromTo(
              img,
              { xPercent: -8 },
              {
                xPercent: 8,
                ease: 'none',
                scrollTrigger: {
                  trigger: img.parentElement,
                  containerAnimation: hscroll,
                  start: 'left right',
                  end: 'right left',
                  scrub: true
                }
              }
            );
          });
        } else {
          gsap.from('.fm-card', {
            y: 40,
            opacity: 0,
            duration: 0.7,
            stagger: 0.12,
            ease: 'power3.out',
            scrollTrigger: { trigger: '.farmers-track', start: 'top 85%' }
          });
        }
        gsap.from('.farmers-head > *', {
          y: 36,
          opacity: 0,
          duration: 0.8,
          stagger: 0.12,
          ease: 'power3.out',
          scrollTrigger: { trigger: '.farmers-head', start: 'top 85%' }
        });
      }

      // ---------- SECTION HEADERS ----------
      qa('.landing-section-header').forEach((h) => {
        gsap.from(h.children, {
          y: 36,
          opacity: 0,
          duration: 0.8,
          stagger: 0.12,
          ease: 'power3.out',
          scrollTrigger: { trigger: h, start: 'top 85%' }
        });
      });

      // ---------- CARD GROUPS (stagger reveal) ----------
      const reveal = (selector, from = {}) => {
        ScrollTrigger.batch(selector, {
          start: 'top 88%',
          once: true,
          onEnter: (els) =>
            gsap.fromTo(
              els,
              { y: 50, opacity: 0, ...from },
              { y: 0, opacity: 1, scale: 1, duration: 0.8, stagger: 0.12, ease: 'power3.out', overwrite: true }
            )
        });
        gsap.set(selector, { opacity: 0 });
      };
      reveal('.feature-card');
      reveal('.role-card', { scale: 0.94 });
      reveal('.produce-preview-card', { scale: 0.96 });
      reveal('.landing-farmer-card');

      // Hover tilt on role cards (desktop only)
      if (desktop) {
        qa('.role-card').forEach((card) => {
          const rx = gsap.quickTo(card, 'rotationY', { duration: 0.4, ease: 'power2.out' });
          const ry = gsap.quickTo(card, 'rotationX', { duration: 0.4, ease: 'power2.out' });
          gsap.set(card, { transformPerspective: 800 });
          card.addEventListener('mousemove', (e) => {
            const r = card.getBoundingClientRect();
            rx(((e.clientX - r.left) / r.width - 0.5) * 10);
            ry(-((e.clientY - r.top) / r.height - 0.5) * 10);
          });
          card.addEventListener('mouseleave', () => { rx(0); ry(0); });
        });
      }

      // ---------- ORDER FLOW ----------
      const flow = q('.order-flow');
      if (flow) {
        const flowTl = gsap.timeline({
          scrollTrigger: { trigger: flow, start: 'top 80%' },
          defaults: { ease: 'power3.out' }
        });
        flowTl
          .from('.flow-step', { y: 30, opacity: 0, scale: 0.85, duration: 0.6, stagger: 0.25 }, 0)
          .to('.flow-line span', { scaleX: 1, duration: 1.4, ease: 'power2.inOut' }, 0.1);
      }

      // ---------- STAT COUNTERS ----------
      qa('.stat-number[data-count]').forEach((el) => {
        const target = Number(el.dataset.count);
        const suffix = el.dataset.suffix || '';
        const obj = { v: 0 };
        el.textContent = '0' + suffix;
        gsap.to(obj, {
          v: target,
          duration: 1.8,
          ease: 'power2.out',
          snap: { v: 1 },
          onUpdate: () => { el.textContent = obj.v + suffix; },
          scrollTrigger: { trigger: el, start: 'top 90%', once: true }
        });
      });
      gsap.from('.stat-item', {
        y: 30, opacity: 0, duration: 0.7, stagger: 0.1, ease: 'power3.out',
        scrollTrigger: { trigger: '.landing-stats', start: 'top 85%' }
      });

      // ---------- FINAL CTA + FOOTER ----------
      gsap.from('.landing-final-cta', {
        scale: 0.92, opacity: 0, duration: 1, ease: 'power3.out',
        scrollTrigger: { trigger: '.landing-final-cta', start: 'top 88%' }
      });
      gsap.from('.landing-final-cta h2, .landing-final-cta p, .landing-final-cta .cta-button', {
        y: 24, opacity: 0, duration: 0.7, stagger: 0.12, ease: 'power3.out',
        scrollTrigger: { trigger: '.landing-final-cta', start: 'top 80%' }
      });
    }
  );

  // The landing page is display:none while logged in. Recalculate positions when it comes back.
  new MutationObserver(() => {
    if (!landing.classList.contains('hidden')) {
      requestAnimationFrame(() => ScrollTrigger.refresh());
    }
  }).observe(landing, { attributes: true, attributeFilter: ['class'] });

  // Layout shifts after images/fonts load
  window.addEventListener('load', () => ScrollTrigger.refresh());
})();
