import { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { searchContent, searchDatabase } from './searchData';
import './SearchBar.css';

export default function SearchBar() {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [mobileModalOpen, setMobileModalOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth <= 900;
    }
    return false;
  });

  const [dropdownStyle, setDropdownStyle] = useState({
    position: 'fixed',
    top: '0px',
    left: '0px',
    width: '360px',
    maxHeight: '400px',
    zIndex: 999999,
    visibility: 'hidden',
  });

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const dropdownRef = useRef(null);
  const modalInputRef = useRef(null);

  // Detect mobile and tablet screen width dynamically (breakpoint <= 900px)
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth <= 900;
      setIsMobile(mobile);
      if (!mobile) {
        setMobileModalOpen(false);
      } else {
        setIsOpen(false);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Compute search results directly using useMemo
  const results = useMemo(() => {
    return query.trim().length > 0 ? searchContent(query) : [];
  }, [query]);

  // Results to display in the mobile modal: dynamic when typing, or initial curated list when empty
  const modalDisplayResults = useMemo(() => {
    if (query.trim().length > 0) {
      return searchContent(query);
    }
    // Full database catalog when empty so user can scroll through all concepts
    return searchDatabase;
  }, [query]);

  // Auto-focus modal input and lock body scroll when mobile modal opens
  useEffect(() => {
    if (mobileModalOpen) {
      document.body.style.overflow = 'hidden';
      const timer = setTimeout(() => {
        modalInputRef.current?.focus();
      }, 60);
      return () => {
        clearTimeout(timer);
        document.body.style.overflow = '';
      };
    } else {
      document.body.style.overflow = '';
    }
  }, [mobileModalOpen]);

  // Dynamically calculate desktop dropdown position directly beneath the search input
  const updateDropdownPosition = useCallback(() => {
    if (!inputRef.current || isMobile) return;
    const rect = inputRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (rect.bottom < 0 || rect.top > vh) {
      return;
    }

    const top = Math.round(rect.bottom + 8);
    const minMargin = 16;
    const maxAvailableWidth = Math.max(260, vw - minMargin * 2);
    const width = Math.min(400, maxAvailableWidth);

    const anchorRight = containerRef.current
      ? containerRef.current.getBoundingClientRect().right
      : rect.right;
    const idealLeft = anchorRight - width;
    const left = Math.max(minMargin, Math.min(idealLeft, vw - width - minMargin));

    const maxHeight = Math.max(220, Math.min(460, vh - top - 24));

    setDropdownStyle({
      position: 'fixed',
      top: `${top}px`,
      left: `${Math.round(left)}px`,
      width: `${Math.round(width)}px`,
      maxHeight: `${Math.round(maxHeight)}px`,
      zIndex: 999999,
      visibility: 'visible',
    });
  }, [isMobile]);

  // Update position synchronously before paint on desktop
  useLayoutEffect(() => {
    if (isOpen && !isMobile) {
      updateDropdownPosition();
    }
  }, [isOpen, isMobile, query, updateDropdownPosition]);

  // Keep desktop dropdown anchored during scroll and resize
  useEffect(() => {
    if (!isOpen || isMobile) return;

    let rafId = null;
    const handleScrollOrResize = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        updateDropdownPosition();
      });
    };

    window.addEventListener('scroll', handleScrollOrResize, { passive: true, capture: true });
    window.addEventListener('resize', handleScrollOrResize, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScrollOrResize, { capture: true });
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen, isMobile, updateDropdownPosition]);

  // Global keyboard shortcut: "/" to focus search / open modal, "Escape" to close
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      const activeEl = document.activeElement;
      const isInputFocused =
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.isContentEditable);

      if (e.key === '/' && !isInputFocused) {
        e.preventDefault();
        if (window.innerWidth <= 900) {
          setMobileModalOpen(true);
          setIsOpen(false);
        } else {
          inputRef.current?.focus();
          setIsOpen(true);
        }
      } else if (e.key === 'Escape') {
        if (mobileModalOpen) {
          e.preventDefault();
          setMobileModalOpen(false);
        } else if (isOpen || query) {
          e.preventDefault();
          setIsOpen(false);
          setQuery('');
          inputRef.current?.blur();
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isOpen, isMobile, mobileModalOpen, query]);

  // Handle clicking outside desktop dropdown to dismiss
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target) &&
        (!dropdownRef.current || !dropdownRef.current.contains(e.target))
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  // Navigate to target section and tab
  const handleSelectResult = useCallback((item) => {
    if (!item) return;

    // Dispatch tab switch if relevant
    if (item.target?.type === 'tab' && item.target.tab) {
      window.dispatchEvent(
        new CustomEvent('switch-materi-tab', {
          detail: {
            tab: item.target.tab,
            saltType: item.target.saltType,
          },
        })
      );
    }

    // Smooth scroll to the target element
    const elementId = item.target?.elementId;
    if (elementId) {
      setTimeout(() => {
        const el = document.getElementById(elementId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 50);
    }

    setIsOpen(false);
    setMobileModalOpen(false);
    inputRef.current?.blur();
    modalInputRef.current?.blur();
  }, []);

  // Keyboard navigation within the desktop dropdown
  const handleInputKeyDown = (e) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (results.length > 0 && results[selectedIndex]) {
        handleSelectResult(results[selectedIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      setQuery('');
      inputRef.current?.blur();
    }
  };

  const handleClear = () => {
    setQuery('');
    setIsOpen(false);
    inputRef.current?.focus();
  };

  // Open Search Modal on Mobile/Tablet (<= 900px)
  const handleTriggerMobileModal = (e) => {
    if (window.innerWidth <= 900) {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      setMobileModalOpen(true);
      setIsOpen(false);
      inputRef.current?.blur();
    }
  };

  return (
    <div className="search-bar-root" ref={containerRef}>
      {/* 1. Main Search Bar Input Field in Navbar */}
      <div
        className={`search-input-wrapper ${isOpen ? 'focused' : ''}`}
        onClick={handleTriggerMobileModal}
        onTouchEnd={handleTriggerMobileModal}
      >
        <span className="search-icon-wrapper" aria-hidden="true">
          <svg
            className="search-magnifier-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </span>

        <input
          ref={inputRef}
          type="text"
          className="search-input-field"
          placeholder={isMobile ? 'Cari konsep...' : 'Cari konsep atau materi...'}
          value={isMobile ? '' : query}
          readOnly={isMobile}
          onClick={handleTriggerMobileModal}
          onFocus={handleTriggerMobileModal}
          onTouchEnd={handleTriggerMobileModal}
          onChange={(e) => {
            if (isMobile) return;
            const val = e.target.value;
            setQuery(val);
            setIsOpen(val.trim().length > 0);
            setSelectedIndex(0);
          }}
          onKeyDown={handleInputKeyDown}
          aria-label="Cari konsep atau materi"
          aria-expanded={isMobile ? mobileModalOpen : isOpen}
          aria-controls={isMobile ? 'search-modal-overlay' : 'search-results-dropdown'}
          aria-autocomplete={isMobile ? undefined : 'list'}
        />

        {/* Clear query button (Desktop only) */}
        {!isMobile && query.length > 0 && (
          <button
            type="button"
            className="search-clear-btn"
            onClick={handleClear}
            aria-label="Hapus kata kunci pencarian"
            title="Hapus pencarian (Esc)"
          >
            ✕
          </button>
        )}

        {/* Keyboard shortcut badge "/" matching screenshot (Desktop only) */}
        <button
          type="button"
          className="search-shortcut-badge"
          onClick={(e) => {
            if (isMobile) {
              handleTriggerMobileModal(e);
            } else {
              inputRef.current?.focus();
            }
          }}
          title="Pintasan cepat: tekan / pada keyboard"
          aria-hidden="true"
          tabIndex={-1}
        >
          /
        </button>
      </div>

      {/* 2. Desktop Dropdown Popover (STRICTLY for Desktop min-width: 901px ONLY) */}
      {!isMobile && isOpen && typeof document !== 'undefined' && createPortal(
        <div
          ref={dropdownRef}
          className="search-dropdown-menu search-portal-dropdown"
          id="search-results-dropdown"
          role="listbox"
          style={dropdownStyle}
        >
          {results.length > 0 ? (
            <>
              <div className="search-dropdown-header">
                <span className="search-count-tag">
                  Ditemukan {results.length} materi terkait &ldquo;{query}&rdquo;
                </span>
                <span className="search-shortcut-hint">Gunakan ↑↓ dan ↵</span>
              </div>

              <div className="search-results-list">
                {results.map((item, idx) => {
                  const isSelected = idx === selectedIndex;
                  return (
                    <div
                      key={item.id}
                      role="option"
                      aria-selected={isSelected}
                      className={`search-result-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleSelectResult(item)}
                      onMouseEnter={() => setSelectedIndex(idx)}
                    >
                      <div className="search-item-icon-box">
                        <span className="search-item-icon">{item.categoryIcon}</span>
                      </div>
                      <div className="search-item-info">
                        <div className="search-item-title-row">
                          <span className="search-item-title">{item.title}</span>
                          <span className="search-item-cat-badge">{item.category}</span>
                        </div>
                        <p className="search-item-desc">{item.description}</p>
                      </div>
                      <div className="search-item-arrow" aria-hidden="true">
                        →
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="search-dropdown-footer">
                <span>Tekan <kbd>↵</kbd> untuk membuka</span>
                <span><kbd>ESC</kbd> untuk menutup</span>
              </div>
            </>
          ) : (
            <div className="search-empty-state">
              <span className="search-empty-icon" aria-hidden="true">
                🔍
              </span>
              <p className="search-empty-message">
                Materi tidak ditemukan. Coba gunakan kata kunci lain.
              </p>
              <span className="search-empty-tips">
                Tips: coba cari &ldquo;garam asam&rdquo;, &ldquo;rumus pH&rdquo;, &ldquo;NaCl&rdquo;, atau &ldquo;Kw&rdquo;
              </span>
            </div>
          )}
        </div>,
        document.body
      )}

      {/* 3. Mobile & Tablet Search Modal Full Overlay (max-width: 900px, Matching Reference Screenshot) */}
      {isMobile && mobileModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="search-modal-backdrop"
          id="search-modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setMobileModalOpen(false);
            }
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="search-modal-title"
        >
          <div className="search-modal-card">
            {/* Modal Header: Judul & Tombol Tutup (X) */}
            <div className="search-modal-header">
              <h2 id="search-modal-title" className="search-modal-title">
                Temukan konsep
              </h2>
              <button
                type="button"
                className="search-modal-close-btn"
                onClick={() => setMobileModalOpen(false)}
                aria-label="Tutup pencarian"
              >
                <svg
                  viewBox="0 0 24 24"
                  width="20"
                  height="20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            {/* Kolom Pencarian Modal */}
            <div className="search-modal-input-wrap">
              <div className="search-modal-input-box">
                <span className="search-modal-search-icon" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    width="18"
                    height="18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                </span>
                <input
                  ref={modalInputRef}
                  type="text"
                  className="search-modal-input"
                  placeholder="Coba: pH, konsentrasi, netralisasi..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Cari konsep materi kimia"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck="false"
                />
                {query.length > 0 && (
                  <button
                    type="button"
                    className="search-modal-clear-btn"
                    onClick={() => {
                      setQuery('');
                      modalInputRef.current?.focus();
                    }}
                    aria-label="Hapus kata kunci pencarian"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Daftar Hasil Pencarian Vertikal dengan Garis Pemisah */}
            <div className="search-modal-results-list">
              {modalDisplayResults.length > 0 ? (
                modalDisplayResults.map((item) => (
                  <div
                    key={item.id}
                    className="search-modal-item"
                    onClick={() => handleSelectResult(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectResult(item);
                      }
                    }}
                  >
                    {/* Ikon materi di sebelah kiri */}
                    <div className="search-modal-item-icon-box" aria-hidden="true">
                      <span>{item.categoryIcon}</span>
                    </div>

                    {/* Judul dan deskripsi materi */}
                    <div className="search-modal-item-info">
                      <h3 className="search-modal-item-title">{item.title}</h3>
                      <p className="search-modal-item-desc">{item.description}</p>
                    </div>

                    {/* Ikon panah di sebelah kanan */}
                    <div className="search-modal-item-arrow" aria-hidden="true">
                      <svg
                        viewBox="0 0 24 24"
                        width="18"
                        height="18"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </div>
                  </div>
                ))
              ) : (
                <div className="search-modal-empty-state">
                  <span className="search-modal-empty-icon" aria-hidden="true">
                    🔍
                  </span>
                  <p className="search-modal-empty-msg">Materi tidak ditemukan</p>
                  <span className="search-modal-empty-sub">
                    Coba kata kunci lain seperti: &ldquo;garam asam&rdquo;, &ldquo;rumus pH&rdquo;, &ldquo;NaCl&rdquo;, atau &ldquo;Kw&rdquo;
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
