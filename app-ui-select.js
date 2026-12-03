// app-ui-select.js - Upgrade Otomatis Semua Dropdown (<select>) Menjadi Modern Digital Popover (Desktop) & Bottom Sheet (Mobile)
(function initDopenDigitalSelect() {
  if (window._dopenDigitalSelectInitialized) return;
  window._dopenDigitalSelectInitialized = true;

  // 1. Injeksi CSS Animasi & Scrollbar Modern
  const styleEl = document.createElement('style');
  styleEl.id = 'dopen-digital-select-css';
  styleEl.textContent = `
    .dopen-select-hidden {
      position: absolute !important;
      width: 1px !important;
      height: 1px !important;
      padding: 0 !important;
      margin: -1px !important;
      overflow: hidden !important;
      clip: rect(0, 0, 0, 0) !important;
      white-space: nowrap !important;
      border: 0 !important;
      pointer-events: none !important;
    }
    @keyframes dopenFadeIn { from { opacity: 0; } to { opacity: 1; } }
    @keyframes dopenPopIn {
      from { opacity: 0; transform: translateY(-6px) scale(0.97); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    @keyframes dopenSheetUp {
      from { transform: translateY(100%); opacity: 0.6; }
      to { transform: translateY(0); opacity: 1; }
    }
    .dopen-ds-backdrop { animation: dopenFadeIn 0.16s ease-out forwards; }
    .dopen-ds-popover { animation: dopenPopIn 0.16s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
    .dopen-ds-sheet { animation: dopenSheetUp 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
    .dopen-ds-scroll::-webkit-scrollbar { width: 5px; }
    .dopen-ds-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 999px; }
    .dopen-ds-scroll::-webkit-scrollbar-track { background: transparent; }
  `;
  document.head.appendChild(styleEl);

  let activePortal = null;
  let activeSelectEl = null;
  let activeTriggerBtn = null;

  function escHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function closeActiveDropdown() {
    if (activePortal) {
      activePortal.remove();
      activePortal = null;
    }
    if (activeTriggerBtn) {
      activeTriggerBtn.setAttribute('aria-expanded', 'false');
      const chev = activeTriggerBtn.querySelector('.dopen-ds-chev');
      if (chev) chev.style.transform = 'rotate(0deg)';
      activeTriggerBtn = null;
    }
    activeSelectEl = null;
    document.body.style.overflow = '';
  }

  function updateTriggerLabel(selectEl, triggerBtn) {
    if (!selectEl || !triggerBtn) return;
    const lbl = triggerBtn.querySelector('.dopen-ds-label');
    const selectedOpt = selectEl.options[selectEl.selectedIndex];
    if (lbl) {
      lbl.textContent = selectedOpt ? selectedOpt.text : 'Pilih opsi...';
    }
  }

  function buildOptionListHtml(selectEl, searchQuery) {
    const q = (searchQuery || '').trim().toLowerCase();
    const opts = Array.from(selectEl.options);
    const filtered = opts.filter(o => !q || (o.text || '').toLowerCase().includes(q));

    if (!filtered.length) {
      return `<div class="py-8 text-center text-xs font-semibold text-slate-400">Tidak ada pilihan yang cocok</div>`;
    }

    return filtered.map(o => {
      const isSelected = o.value === selectEl.value;
      const isDisabled = o.disabled;
      return `
        <button type="button"
          data-val="${escHtml(o.value)}"
          ${isDisabled ? 'disabled' : ''}
          class="dopen-ds-opt w-full text-left px-3.5 py-2.5 md:py-2 rounded-xl flex items-center justify-between gap-2.5 text-xs transition-all
            ${isDisabled ? 'opacity-40 cursor-not-allowed text-slate-400' : 'cursor-pointer'}
            ${isSelected
              ? 'bg-gradient-to-r from-[#0B3E8C] to-[#1264D8] text-white font-black shadow-sm border border-amber-400'
              : 'text-slate-700 hover:bg-blue-50 hover:text-[#0B3E8C] font-bold border border-transparent'}">
          <span class="leading-snug break-words">${escHtml(o.text)}</span>
          ${isSelected
            ? `<span class="w-5 h-5 rounded-full bg-amber-400 text-slate-900 flex items-center justify-center shrink-0 text-[10px] font-black">✓</span>`
            : `<span class="w-4 h-4 rounded-full border-2 border-slate-200 shrink-0"></span>`}
        </button>
      `;
    }).join('');
  }

  function openDropdownFor(selectEl, triggerBtn) {
    if (selectEl.disabled) return;
    if (activeSelectEl === selectEl) {
      closeActiveDropdown();
      return;
    }
    closeActiveDropdown();

    activeSelectEl = selectEl;
    activeTriggerBtn = triggerBtn;
    triggerBtn.setAttribute('aria-expanded', 'true');
    const chev = triggerBtn.querySelector('.dopen-ds-chev');
    if (chev) chev.style.transform = 'rotate(180deg)';

    const isMobile = window.innerWidth < 768;
    const needSearch = selectEl.options.length >= 6;
    const portal = document.createElement('div');
    portal.className = 'dopen-select-portal fixed inset-0 z-[9999]';
    activePortal = portal;

    // Cari judul label dari elemen sebelumnya jika ada
    let titleText = 'Pilih Opsi';
    const prevLabel = selectEl.parentElement?.querySelector('label, span.text-\\[10px\\]');
    if (prevLabel && prevLabel.textContent.trim().length > 1 && prevLabel.textContent.trim().length < 45) {
      titleText = prevLabel.textContent.trim();
    }

    if (isMobile) {
      document.body.style.overflow = 'hidden';
      portal.innerHTML = `
        <div class="dopen-ds-backdrop fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"></div>
        <div class="dopen-ds-sheet fixed inset-x-0 bottom-0 bg-white rounded-t-3xl border-t-2 border-amber-400 shadow-2xl max-h-[78vh] flex flex-col overflow-hidden">
          <div class="pt-2.5 pb-2 px-4 border-b border-slate-100 bg-gradient-to-r from-[#051E4A] to-[#1264D8] text-white">
            <div class="w-10 h-1 bg-white/40 rounded-full mx-auto mb-2.5"></div>
            <div class="flex justify-between items-center">
              <div class="font-black text-xs tracking-wide uppercase text-amber-300">${escHtml(titleText)}</div>
              <button type="button" class="dopen-ds-close w-7 h-7 rounded-xl bg-white/15 text-white font-black text-xs flex items-center justify-center">✕</button>
            </div>
          </div>
          ${needSearch ? `
            <div class="p-3 bg-slate-50 border-b border-slate-100">
              <input type="text" class="dopen-ds-search w-full px-3.5 py-2.5 rounded-xl bg-white border-2 border-slate-200 focus:border-[#1264D8] outline-none text-xs font-semibold text-slate-800" placeholder="Cari pilihan..." />
            </div>
          ` : ''}
          <div class="dopen-ds-list dopen-ds-scroll p-3 space-y-1.5 overflow-y-auto flex-1 pb-6">
            ${buildOptionListHtml(selectEl, '')}
          </div>
        </div>
      `;
    } else {
      const rect = triggerBtn.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const popWidth = Math.min(Math.max(rect.width, 230), vw - 24);
      let left = rect.left;
      if (left + popWidth > vw - 12) left = Math.max(12, vw - popWidth - 12);

      const spaceBelow = vh - rect.bottom - 12;
      const openUpward = spaceBelow < 240 && rect.top > 240;
      const posStyle = openUpward
        ? `left:${left}px; width:${popWidth}px; bottom:${vh - rect.top + 6}px;`
        : `left:${left}px; width:${popWidth}px; top:${rect.bottom + 6}px;`;

      portal.innerHTML = `
        <div class="dopen-ds-backdrop fixed inset-0 bg-transparent"></div>
        <div class="dopen-ds-popover fixed bg-white/98 backdrop-blur-md rounded-2xl border-2 border-amber-400 shadow-2xl overflow-hidden flex flex-col" style="${posStyle} max-height: 310px;">
          ${needSearch ? `
            <div class="p-2 bg-slate-50 border-b border-slate-100">
              <input type="text" class="dopen-ds-search w-full px-3 py-1.5 rounded-xl bg-white border border-slate-200 focus:border-[#1264D8] outline-none text-xs font-semibold text-slate-800" placeholder="Cari pilihan..." />
            </div>
          ` : ''}
          <div class="dopen-ds-list dopen-ds-scroll p-1.5 space-y-1 overflow-y-auto">
            ${buildOptionListHtml(selectEl, '')}
          </div>
        </div>
      `;
    }

    document.body.appendChild(portal);

    const listEl = portal.querySelector('.dopen-ds-list');
    const searchEl = portal.querySelector('.dopen-ds-search');
    const backdropEl = portal.querySelector('.dopen-ds-backdrop');
    const closeBtn = portal.querySelector('.dopen-ds-close');

    if (backdropEl) backdropEl.addEventListener('click', closeActiveDropdown);
    if (closeBtn) closeBtn.addEventListener('click', closeActiveDropdown);

    function bindOptionClicks() {
      listEl.querySelectorAll('.dopen-ds-opt').forEach(optBtn => {
        optBtn.addEventListener('click', () => {
          const val = optBtn.getAttribute('data-val');
          const changed = selectEl.value !== val;
          selectEl.value = val;
          updateTriggerLabel(selectEl, triggerBtn);
          closeActiveDropdown();
          if (changed) {
            selectEl.dispatchEvent(new Event('change', { bubbles: true }));
          }
        });
      });
    }

    bindOptionClicks();

    if (searchEl) {
      if (!isMobile) setTimeout(() => searchEl.focus(), 30);
      searchEl.addEventListener('input', () => {
        listEl.innerHTML = buildOptionListHtml(selectEl, searchEl.value);
        bindOptionClicks();
      });
    }
  }

  function enhanceSelect(selectEl) {
    if (!selectEl || selectEl.dataset.dopenSelect === '1' || selectEl.multiple) return;
    if (selectEl.closest('.dopen-select-portal')) return;
    selectEl.dataset.dopenSelect = '1';

    const origClasses = selectEl.className || '';
    const isCompactHeader = !origClasses.includes('dopen-input') && (origClasses.includes('bg-white') || origClasses.includes('bg-blue-50'));

    // Pertahankan kelas layout grid/flex dari select asli
    const layoutTokens = origClasses.split(/\s+/).filter(c =>
      /^(w-|flex-|col-span-|row-span-|mt-|mb-|ml-|mr-|my-|mx-|shrink-0|self-)/.test(c)
    );
    if (!isCompactHeader && !layoutTokens.some(c => c.startsWith('w-'))) {
      layoutTokens.push('w-full');
    }

    const wrap = document.createElement('div');
    wrap.className = `dopen-select-wrap relative ${layoutTokens.join(' ')}`.trim();

    const triggerBtn = document.createElement('button');
    triggerBtn.type = 'button';
    triggerBtn.setAttribute('aria-haspopup', 'listbox');
    triggerBtn.setAttribute('aria-expanded', 'false');

    if (isCompactHeader) {
      const isBluePill = origClasses.includes('bg-blue-50');
      triggerBtn.className = `dopen-ds-trigger w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl text-xs font-black border-2 border-amber-400 shadow-sm transition-all active:scale-[0.98] ${
        isBluePill
          ? 'bg-blue-50 hover:bg-blue-100 text-[#0B3E8C]'
          : 'bg-white/95 hover:bg-white text-slate-900'
      }`;
    } else {
      triggerBtn.className = `dopen-ds-trigger w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-blue-50/40 text-slate-800 text-xs font-bold border-2 border-slate-200 hover:border-[#1264D8] focus:border-[#1264D8] focus:ring-2 focus:ring-blue-500/20 shadow-sm transition-all text-left`;
    }

    triggerBtn.innerHTML = `
      <span class="dopen-ds-label truncate flex-1 text-left"></span>
      <svg class="dopen-ds-chev w-4 h-4 text-[#1264D8] shrink-0 transition-transform duration-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="6 9 12 15 18 9"></polyline>
      </svg>
    `;

    selectEl.parentNode.insertBefore(wrap, selectEl);
    wrap.appendChild(selectEl);
    wrap.appendChild(triggerBtn);
    selectEl.classList.add('dopen-select-hidden');

    updateTriggerLabel(selectEl, triggerBtn);

    triggerBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openDropdownFor(selectEl, triggerBtn);
    });

    selectEl.addEventListener('change', () => updateTriggerLabel(selectEl, triggerBtn));
  }

  let scanQueued = false;
  function scanAllSelects() {
    if (scanQueued) return;
    scanQueued = true;
    requestAnimationFrame(() => {
      scanQueued = false;
      if (activeSelectEl && !document.body.contains(activeSelectEl)) {
        closeActiveDropdown();
      }
      document.querySelectorAll('select:not([data-dopen-select="1"])').forEach(enhanceSelect);
    });
  }

  // Pantau perubahan DOM otomatis saat pindah tab
  const observer = new MutationObserver(scanAllSelects);
  observer.observe(document.body, { childList: true, subtree: true });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeActiveDropdown();
  });
  window.addEventListener('resize', () => {
    if (activePortal) closeActiveDropdown();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scanAllSelects);
  } else {
    scanAllSelects();
  }
})();
