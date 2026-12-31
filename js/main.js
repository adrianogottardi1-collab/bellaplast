(() => {
  'use strict';

  const config = window.BELLAPLAST_CONFIG;
  if (!config) return;

  // =========================================================================
  // 1. Menu Mobile Acessível
  // =========================================================================
  const menuBtn = document.getElementById('btn-mobile-menu');
  const mobileNav = document.getElementById('mobile-nav');

  function setMobileMenu(open) {
    if (!menuBtn || !mobileNav) return;
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Fechar menu de navegação' : 'Abrir menu de navegação');
    mobileNav.hidden = !open;
  }

  if (menuBtn && mobileNav) {
    menuBtn.addEventListener('click', () => {
      const isOpen = menuBtn.getAttribute('aria-expanded') === 'true';
      setMobileMenu(!isOpen);
    });

    for (const link of mobileNav.querySelectorAll('a')) {
      link.addEventListener('click', () => setMobileMenu(false));
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuBtn.getAttribute('aria-expanded') === 'true') {
        setMobileMenu(false);
        menuBtn.focus();
      }
    });
  }

  // =========================================================================
  // 2. Seção "O Produto": 7 Cores Clicáveis + Preço por m²
  // =========================================================================
  const productColorList = document.getElementById('product-color-list');
  const productPriceValue = document.getElementById('product-price-value');

  if (productPriceValue) {
    const p = config.product.pricePerSqm;
    productPriceValue.textContent =
      typeof p === 'number' && Number.isFinite(p) && p > 0
        ? p.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) + ' / m²'
        : 'Consulte o valor no WhatsApp';
  }

  if (productColorList) {
    productColorList.innerHTML = '';
    for (const color of config.product.colors) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'color-chip-btn';
      btn.innerHTML = `
        <span class="color-dot" style="background-color: ${color.hex}"></span>
        <span>${color.name}</span>
      `;
      btn.addEventListener('click', () => {
        if (window.BellaPlastSimulator && typeof window.BellaPlastSimulator.setMainColor === 'function') {
          window.BellaPlastSimulator.setMainColor(color.id);
        }
        const simSection = document.getElementById('simulador');
        if (simSection) simSection.scrollIntoView({ behavior: 'smooth' });
      });
      productColorList.appendChild(btn);
    }
  }

  // =========================================================================
  // 3. Portfólio: Galeria das 9 Fotos, Filtros e Lightbox Nativo (<dialog>)
  // =========================================================================
  const portfolioGrid = document.getElementById('portfolio-grid');
  const filterButtons = Array.from(document.querySelectorAll('#portfolio-filters .filter-btn'));
  const lightbox = document.getElementById('lightbox-dialog');
  const lbImg = document.getElementById('lightbox-img');
  const lbTitle = document.getElementById('lightbox-title');
  const lbCategory = document.getElementById('lightbox-category');
  const lbCaption = document.getElementById('lightbox-caption');
  const lbPrev = document.getElementById('lightbox-prev');
  const lbNext = document.getElementById('lightbox-next');

  let activeFilter = 'Todos';
  let filteredItems = [...config.portfolio];
  let currentLightboxIndex = 0;

  function renderPortfolio() {
    if (!portfolioGrid) return;
    filteredItems =
      activeFilter === 'Todos'
        ? [...config.portfolio]
        : config.portfolio.filter((item) => item.tags.includes(activeFilter));

    portfolioGrid.innerHTML = '';

    filteredItems.forEach((item, index) => {
      const isStudio = item.id === '09-placa-preta-produto';
      const card = document.createElement('figure');
      card.className = 'portfolio-card';
      card.innerHTML = `
        <button
          type="button"
          class="portfolio-trigger ${isStudio ? 'is-studio-photo' : ''}"
          aria-label="Ampliar foto: ${item.title}"
        >
          <img src="${item.src}" alt="${item.title} — ${item.caption} | BellaPlast" loading="lazy" />
          <span class="portfolio-watermark" aria-hidden="true">BellaPlast</span>
          <span class="portfolio-zoom-hint" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
          </span>
        </button>
        <figcaption class="portfolio-meta">
          <span class="portfolio-cat">${item.category}</span>
          <h3>${item.title}</h3>
          <p>${item.caption}</p>
        </figcaption>
      `;

      card.querySelector('.portfolio-trigger').addEventListener('click', () => {
        openLightbox(index);
      });

      portfolioGrid.appendChild(card);
    });
  }

  function updateLightboxView() {
    const item = filteredItems[currentLightboxIndex];
    if (!item || !lbImg) return;
    lbImg.src = item.src;
    lbImg.alt = `${item.title} — ${item.caption}`;
    lbTitle.textContent = item.title;
    lbCategory.textContent = `${item.category} · ${currentLightboxIndex + 1} de ${filteredItems.length}`;
    lbCaption.textContent = item.caption;
  }

  function openLightbox(index) {
    if (!lightbox || filteredItems.length === 0) return;
    currentLightboxIndex = index;
    updateLightboxView();
    if (!lightbox.open) lightbox.showModal();
  }

  function stepLightbox(delta) {
    if (filteredItems.length === 0) return;
    currentLightboxIndex =
      (currentLightboxIndex + delta + filteredItems.length) % filteredItems.length;
    updateLightboxView();
  }

  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter || 'Todos';
      filterButtons.forEach((b) =>
        b.setAttribute('aria-pressed', String(b === btn))
      );
      renderPortfolio();
    });
  });

  // Cartões de ambientes (Benefícios) filtram o Portfólio automaticamente ao clicar
  for (const jumpLink of document.querySelectorAll('[data-portfolio-jump]')) {
    jumpLink.addEventListener('click', () => {
      const cat = jumpLink.dataset.portfolioJump || 'Todos';
      const targetBtn = filterButtons.find((b) => b.dataset.filter === cat);
      if (targetBtn) targetBtn.click();
    });
  }

  if (lbPrev) lbPrev.addEventListener('click', () => stepLightbox(-1));
  if (lbNext) lbNext.addEventListener('click', () => stepLightbox(1));

  if (lightbox) {
    lightbox.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepLightbox(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepLightbox(1);
      }
    });

    // Fallback de light-dismiss para navegadores sem suporte nativo a closedby="any"
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e, dialog) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let downOut = false;
      lightbox.addEventListener('pointerdown', (e) => {
        downOut = outside(e, lightbox);
      });
      lightbox.addEventListener('pointerup', (e) => {
        if (downOut && outside(e, lightbox)) lightbox.close();
      });
    }
  }

  renderPortfolio();

  // =========================================================================
  // 4. Prova Social / Depoimentos
  // =========================================================================
  const testimonialsGrid = document.getElementById('testimonials-grid');
  if (testimonialsGrid && Array.isArray(config.testimonials)) {
    testimonialsGrid.innerHTML = '';
    for (const item of config.testimonials) {
      const card = document.createElement('article');
      card.className = 'testimonial-card reveal';
      card.innerHTML = `
        <div class="testimonial-stars" aria-label="Avaliação 5 de 5 estrelas">★★★★★</div>
        <blockquote class="testimonial-quote">“${item.quote}”</blockquote>
        <footer class="testimonial-author">
          <strong>${item.author}</strong>
          <span>${item.context}</span>
        </footer>
      `;
      testimonialsGrid.appendChild(card);
    }
  }

  // =========================================================================
  // 5. Gancho opcional de rastreamento de cliques no WhatsApp (Meta Pixel / GA4)
  // =========================================================================
  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-track-whatsapp]');
    if (!target) return;
    const source = target.getAttribute('data-track-whatsapp');
    if (typeof window.fbq === 'function') {
      window.fbq('track', 'Contact', { content_name: source });
    }
    if (typeof window.gtag === 'function') {
      window.gtag('event', 'whatsapp_click', { event_label: source });
    }
  });

  // =========================================================================
  // 6. Animações suaves de entrada (respeitando prefers-reduced-motion)
  // =========================================================================
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const revealItems = Array.from(document.querySelectorAll('.reveal'));

  if (!prefersReducedMotion && 'IntersectionObserver' in window && revealItems.length > 0) {
    document.documentElement.classList.add('js-reveal-ready');
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );
    revealItems.forEach((el) => io.observe(el));
  }

  // =========================================================================
  // 7. Ocultar botão flutuante de WhatsApp enquanto o Simulador estiver na tela
  // =========================================================================
  const floatBtn = document.getElementById('whatsapp-float');
  const simSection = document.getElementById('simulador');
  if (floatBtn && simSection && 'IntersectionObserver' in window) {
    const simObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          floatBtn.classList.toggle('is-hidden', entry.isIntersecting);
        }
      },
      { threshold: 0.08 }
    );
    simObserver.observe(simSection);
  }

  // Ano dinâmico no rodapé
  const yearEl = document.getElementById('footer-year');
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }
})();
