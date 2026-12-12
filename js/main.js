/* ==========================================================================
   JAVASCRIPT FOR INDEX.HTML (HOME PAGE)
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  // Mobile Navigation Menu Toggle
  const mobileToggle = document.getElementById('mobileToggle');
  const navLinks = document.getElementById('navLinks');

  if (mobileToggle && navLinks) {
    mobileToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      navLinks.classList.toggle('mobile-open');
      mobileToggle.classList.toggle('active');
    });

    document.addEventListener('click', (e) => {
      if (!navLinks.contains(e.target) && !mobileToggle.contains(e.target)) {
        navLinks.classList.remove('mobile-open');
        mobileToggle.classList.remove('active');
      }
    });
  }

  // Hero Section 3-Circle Infinite Carousel
  const items = document.querySelectorAll('#heroCarousel .carousel-item');
  const prevBtn = document.getElementById('carouselPrev');
  const nextBtn = document.getElementById('carouselNext');

  if (items.length > 0) {
    let currentIndex = 0;
    const total = items.length;
    let autoSlideTimer = null;

    const heroCaption = document.getElementById('heroCaption');
    const heroCounter = document.getElementById('heroCounter');

    function updateCarousel() {
      const activeImg = items[currentIndex].querySelector('img');
      if (heroCaption && activeImg) heroCaption.textContent = activeImg.alt;
      if (heroCounter) {
        const pad = (n) => String(n).padStart(2, '0');
        heroCounter.textContent = `${pad(currentIndex + 1)} / ${pad(total)}`;
      }

      items.forEach((item, index) => {
        item.classList.remove('active', 'prev-item', 'next-item');

        if (index === currentIndex) {
          item.classList.add('active');
        } else if (index === (currentIndex - 1 + total) % total) {
          item.classList.add('prev-item');
        } else if (index === (currentIndex + 1) % total) {
          item.classList.add('next-item');
        }
      });
    }

    function slideNext() {
      currentIndex = (currentIndex + 1) % total;
      updateCarousel();
    }

    function slidePrev() {
      currentIndex = (currentIndex - 1 + total) % total;
      updateCarousel();
    }

    if (nextBtn) nextBtn.addEventListener('click', slideNext);
    if (prevBtn) prevBtn.addEventListener('click', slidePrev);

    items.forEach((item, index) => {
      item.addEventListener('click', () => {
        if (index !== currentIndex) {
          currentIndex = index;
          updateCarousel();
        }
      });
    });

    function startAutoSlide() {
      stopAutoSlide(); // never run more than one timer at a time
      autoSlideTimer = setInterval(slideNext, 4000);
    }

    function stopAutoSlide() {
      if (autoSlideTimer) clearInterval(autoSlideTimer);
      autoSlideTimer = null;
    }

    const wrapper = document.querySelector('.hero-visual');
    if (wrapper) {
      wrapper.addEventListener('mouseenter', stopAutoSlide);
      wrapper.addEventListener('mouseleave', startAutoSlide);
    }

    updateCarousel();
    startAutoSlide();
  }

  // Space Documentation Single Photo Switcher
  const spaceMainImage = document.getElementById('spaceMainImage');
  const spaceActiveBadge = document.getElementById('spaceActiveBadge');
  const spaceTabBtns = document.querySelectorAll('.space-tab-btn');

  if (spaceMainImage && spaceTabBtns.length > 0) {
    spaceTabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        spaceTabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        const newSrc = btn.getAttribute('data-img');
        const newLabel = btn.getAttribute('data-label');

        spaceMainImage.style.opacity = '0.3';
        setTimeout(() => {
          spaceMainImage.src = newSrc;
          spaceMainImage.alt = newLabel;
          if (spaceActiveBadge) spaceActiveBadge.textContent = newLabel;
          spaceMainImage.style.opacity = '1';
        }, 150);
      });
    });
  }
  // ========================================================================
  // SUPABASE DYNAMIC REVIEWS
  // ========================================================================

  // Fallback dataset for when Supabase is blocked by browser shields (e.g. Brave Shields / Adblockers)
  const FALLBACK_REVIEWS = [
    {
      id: 10,
      guest_name: 'Mamatama Arum',
      guest_subtitle: 'Local Guide • 14 reviews',
      platform: 'google',
      platform_label: 'Google 5.0 ★',
      avatar_initial: 'M',
      review_short: 'Stayed here for 2 days, the place is spacious, clean, comfortable, strategically located near Malioboro Street and Beringharjo Market',
      review_full: 'Stayed here for 2 days, the place is spacious, clean, comfortable, strategically located near Malioboro Street and Beringharjo Market, just a short walk to get there.'
    },
    {
      id: 4,
      guest_name: 'Felix',
      guest_subtitle: '4 reviews • 2 photos',
      platform: 'google',
      platform_label: 'Google 5.0 ★',
      avatar_initial: 'F',
      review_short: "This place is very affordable and also very cozy. The homestay itself is near Malioboro which is very nice, because it doesn't take long to reach Malioboro.",
      review_full: "This place is very affordable and also very cozy. The homestay itself is near Malioboro which is very nice, because it doesn't take long to reach Malioboro. Also the homestay is clean and comfortable with the AC and some snacks provided by the owner."
    },
    {
      id: 2,
      guest_name: 'Allam',
      guest_subtitle: 'Indonesia',
      platform: 'booking',
      platform_label: 'Booking.com 10/10',
      avatar_initial: 'A',
      review_short: 'Good place. The owner prepare everything you expect in the house. Spacious & clean. Additional cost for public parking.',
      review_full: 'Good place. The owner prepare everything you expect in the house. Spacious & clean. Additional cost for public parking.'
    },
    {
      id: 11,
      guest_name: "Robi'ah Al-Adawiyah",
      guest_subtitle: 'Local Guide • 205 reviews',
      platform: 'google',
      platform_label: 'Google 5.0 ★',
      avatar_initial: 'R',
      review_short: "After visiting Yogyakarta many times, I've tried several hotels. I tried renting a villa near Malioboro because I was bringing my parents. Thankfully, I got a beautiful, clean, and fragrant villa...",
      review_full: "After visiting Yogyakarta many times, I've tried several hotels. I tried renting a villa near Malioboro because I was bringing my parents. Thankfully, I got a beautiful, clean, and fragrant villa. It's fully equipped with Netflix, and the villa is very comfortable. More importantly, the property management is kind and communicative."
    },
    {
      id: 12,
      guest_name: 'Hani',
      guest_subtitle: 'Airbnb Guest',
      platform: 'airbnb',
      platform_label: 'Airbnb 5.0 ★',
      avatar_initial: 'H',
      review_short: "The place is very strategic, very close to Malioboro and Bringharjo Market. It's very easy to find, and the host is kind and very responsive...",
      review_full: "The place is very strategic, very close to Malioboro and Bringharjo Market. It's very easy to find, and the host is kind and very responsive. Hopefully there will be another opportunity to visit there. Thank you - Hani"
    },
    {
      id: 13,
      guest_name: 'Dinda',
      guest_subtitle: 'Airbnb Guest',
      platform: 'airbnb',
      platform_label: 'Airbnb 5.0 ★',
      avatar_initial: 'D',
      review_short: 'Super recommended, the owner is very friendly thanks Ko Andre, the house is clean, smells good, the facilities are okay. Just a 3-minute walk to Malioboro...',
      review_full: 'Super recommended, the owner is very friendly thanks Ko Andre, the house is clean, smells good, the facilities are okay. Just a 3-minute walk to Malioboro really worth it staying here with 7 friends, everyone said it was comfortable and will come back to stay here if they go to Jogja'
    },
    {
      id: 14,
      guest_name: 'Hilda',
      guest_subtitle: 'Indonesia',
      platform: 'booking',
      platform_label: 'Booking.com 10/10',
      avatar_initial: 'H',
      review_short: 'Thank you for the comfortable facilities; everything was fully equipped, and the location was strategic.',
      review_full: "Thank you for the comfortable facilities; everything was fully equipped, and the location was strategic. It's a great recommendation for a place to stay near Malioboro."
    }
  ];

  async function fetchAndRenderReviews() {
    let reviews = null;

    if (typeof supabaseClient !== 'undefined' && supabaseClient) {
      try {
        const { data, error } = await supabaseClient
          .from('reviews')
          .select('*')
          .order('display_order', { ascending: true });

        if (!error && data && data.length > 0) {
          reviews = data;
        }
      } catch (err) {
        console.warn('Supabase fetch failed or blocked, using fallback reviews dataset:', err);
      }
    }

    // Fallback to local reviews dataset if Supabase is blocked or unavailable
    if (!reviews || reviews.length === 0) {
      reviews = FALLBACK_REVIEWS;
    }

    renderReviewCards(reviews);
    initReviewCarousel();
    initReadMoreToggle();
  }

  const trackSingle = document.getElementById('reviewsTrackSingle');

  if (trackSingle) {
    fetchAndRenderReviews();
  }

  // Escape text from the database before putting it into HTML
  function escapeHTML(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Where each review was posted, and the public listing it links back to
  const REVIEW_SOURCES = {
    google: {
      name: 'Google',
      posted: 'Posted on Google',
      linkText: 'View on Google Maps',
      url: 'https://www.google.com/maps/place/Acrolia+Homestay+Malioboro/@-7.797447,110.3654625,17z/data=!3m1!4b1!4m6!3m5!1s0x2e7a57416631ec63:0xed104c0d7b2878c2!8m2!3d-7.797447!4d110.3680374',
      scale: 5
    },
    airbnb: {
      name: 'Airbnb',
      posted: 'Posted on Airbnb',
      linkText: 'View on Airbnb',
      url: 'https://www.airbnb.com/rooms/1575852373398861112',
      scale: 5
    },
    booking: {
      name: 'Booking.com',
      posted: 'Posted on Booking.com',
      linkText: 'View on Booking.com',
      url: 'https://www.booking.com/Share-b2XcSw',
      scale: 10
    }
  };

  // Avatar colours, picked from the guest's name so each guest keeps the same one
  const AVATAR_COLORS = ['#5C6BC0', '#00897B', '#E65100', '#6D4C41', '#8E24AA', '#2E7D32', '#C2185B', '#00838F'];

  function avatarColor(name) {
    let hash = 0;
    for (const ch of String(name)) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
  }

  // The score is stored inside platform_label, e.g. "Google 5.0 ★" or "Booking.com 10/10"
  function parseScore(label, scale) {
    const match = String(label || '').match(/(\d+(?:\.\d+)?)\s*(?:\/\s*10|★)/);
    if (match) return parseFloat(match[1]);
    return scale; // every review we display is a top score; fall back to the maximum
  }

  function starsHTML(score) {
    const full = Math.round(score);
    let html = '';
    for (let i = 1; i <= 5; i++) {
      html += `<svg class="rc-star${i <= full ? '' : ' is-empty'}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.94 6.5 7.06.7-5.3 4.76 1.53 6.96L12 17.77l-6.23 3.65 1.53-6.96L2 9.7l7.06-.7z"/></svg>`;
    }
    return html;
  }

  function sourceMarkHTML(platform) {
    if (platform === 'google') {
      return '<span class="rc-mark rc-mark--google" aria-hidden="true"><b>G</b></span><span class="rc-source-name">Google</span>';
    }
    if (platform === 'airbnb') {
      return '<span class="rc-source-name rc-wordmark--airbnb">airbnb</span>';
    }
    return '<span class="rc-source-name rc-wordmark--booking">Booking<i>.com</i></span>';
  }

  function renderReviewCards(reviews) {
    const cardsHTML = reviews.map((raw) => {
      const platform = REVIEW_SOURCES[raw.platform] ? raw.platform : 'google';
      const source = REVIEW_SOURCES[platform];
      const score = parseScore(raw.platform_label, source.scale);
      const text = escapeHTML(raw.review_full || raw.review_short).trim().replace(/^&quot;|&quot;$/g, '').trim();
      const name = escapeHTML(raw.guest_name);
      const initial = escapeHTML(raw.avatar_initial || String(raw.guest_name || '?').charAt(0));
      const sub = escapeHTML(raw.guest_subtitle);

      const rating = platform === 'booking'
        ? `<span class="rc-score" aria-label="Scored ${score} out of 10">${score % 1 === 0 ? score : score.toFixed(1)}</span><span class="rc-score-label">out of 10</span>`
        : `<span class="rc-stars" aria-label="Rated ${score} out of 5">${starsHTML(score)}</span><span class="rc-score-text">${score.toFixed(1)}</span>`;

      return `
        <article class="review-card review-card--${platform}">
          <header class="rc-head">
            <span class="rc-avatar" style="background:${avatarColor(raw.guest_name)}" aria-hidden="true">${initial}</span>
            <span class="rc-who">
              <span class="rc-name">${name}</span>
              ${sub ? `<span class="rc-sub">${sub}</span>` : ''}
            </span>
            <span class="rc-source" title="${source.posted}">${sourceMarkHTML(platform)}</span>
          </header>
          <div class="rc-rating">${rating}</div>
          <p class="rc-text">${text}</p>
          <button class="rc-more" type="button" hidden>Read more</button>
          <footer class="rc-foot">
            <span>${source.posted}</span>
            <a href="${source.url}" target="_blank" rel="noopener noreferrer">${source.linkText} ↗</a>
          </footer>
        </article>
      `;
    }).join('');

    trackSingle.innerHTML = cardsHTML;
  }

  function initReviewCarousel() {
    const cards = trackSingle.querySelectorAll('.review-card');
    const prevBtn = document.getElementById('reviewsPrev');
    const nextBtn = document.getElementById('reviewsNext');
    const counter = document.getElementById('reviewsCounter');
    if (cards.length === 0) return;

    const step = () => cards[0].getBoundingClientRect().width + parseFloat(getComputedStyle(trackSingle).columnGap || 0);

    function update() {
      const index = Math.round(trackSingle.scrollLeft / step());
      const maxScroll = trackSingle.scrollWidth - trackSingle.clientWidth;
      if (counter) counter.textContent = `${Math.min(index + 1, cards.length)} / ${cards.length}`;
      if (prevBtn) prevBtn.disabled = trackSingle.scrollLeft <= 2;
      if (nextBtn) nextBtn.disabled = trackSingle.scrollLeft >= maxScroll - 2;
    }

    if (prevBtn) prevBtn.addEventListener('click', () => trackSingle.scrollBy({ left: -step(), behavior: 'smooth' }));
    if (nextBtn) nextBtn.addEventListener('click', () => trackSingle.scrollBy({ left: step(), behavior: 'smooth' }));

    let scrollTimer = null;
    trackSingle.addEventListener('scroll', () => {
      if (scrollTimer) cancelAnimationFrame(scrollTimer);
      scrollTimer = requestAnimationFrame(update);
    }, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  // Long reviews are cut to a few lines; show "Read more" only where text is actually cut
  function initReadMoreToggle() {
    trackSingle.querySelectorAll('.review-card').forEach((card) => {
      const text = card.querySelector('.rc-text');
      const btn = card.querySelector('.rc-more');
      if (!text || !btn) return;

      if (text.scrollHeight > text.clientHeight + 2) btn.hidden = false;

      btn.addEventListener('click', () => {
        const expanded = card.classList.toggle('is-expanded');
        btn.textContent = expanded ? 'Show less' : 'Read more';
      });
    });
  }

  // Scroll Reveal Fade-In Observer (Lightweight & 60fps Native Performance)
  const revealElements = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && revealElements.length > 0) {
    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('revealed');
          obs.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.12,
      rootMargin: '0px 0px -40px 0px'
    });

    revealElements.forEach(el => observer.observe(el));
  } else {
    revealElements.forEach(el => el.classList.add('revealed'));
  }
});

