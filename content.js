(() => {
	const OUR_ITEM_ID = 'ghx-issue-ctx-action-hide-card';
	const OUR_LI_ID = 'ghx-issue-ctx-action-hide-card-container';
	const STORE_KEY = `__hide_element_rc__${location.origin}${location.pathname}`;

	// --- create a dedicated stylesheet we can append rules to ---
	const style = document.createElement('style');
	style.id = '__hide_element_rc_css';
	document.documentElement.appendChild(style);
	const sheet = style.sheet;

	// helpers for CSS rule mgmt
	const rulesIndexByKey = new Map(); // issueKey -> index in sheet.cssRules

	function addCssRuleForKey(issueKey) {
		if (!sheet || !issueKey || rulesIndexByKey.has(issueKey)) return;
		// Avoid hiding the drag preview/placeholder to not break DnD UX
		const selector = `*[data-issue-key="${CSS.escape(
			issueKey,
		)}"]:not(.ghx-dragging):not(.ghx-ghost):not(.ghx-placeholder)`;
		const rule = `${selector}{display:none!important}`;
		const idx = sheet.insertRule(rule, sheet.cssRules.length);
		rulesIndexByKey.set(issueKey, idx);
	}

	function rebuildAllRules(keys) {
		if (!sheet) return;
		// wipe and rebuild
		for (let i = sheet.cssRules.length - 1; i >= 0; i--) sheet.deleteRule(i);
		rulesIndexByKey.clear();
		keys.forEach(addCssRuleForKey);
	}

	// ---- storage helpers (session persists across reloads in this session) ----
	const S = chrome.storage?.session ?? chrome.storage?.local;
	const loadSet = async () => {
		try {
			const obj = await S.get(STORE_KEY);
			return new Set(Array.isArray(obj?.[STORE_KEY]) ? obj[STORE_KEY] : []);
		} catch {
			return new Set();
		}
	};
	const saveSet = async (set) => {
		try {
			await S.set({ [STORE_KEY]: Array.from(set) });
		} catch {}
	};

	// ---- last right-clicked element ----
	let lastRightClicked = null;
	const setLast = (e) => {
		lastRightClicked = e.target;
	};
	document.addEventListener('mousedown', (e) => e.button === 2 && setLast(e), true);
	document.addEventListener('contextmenu', setLast, true);

	// ---- prefer Jira card containers ----
	function pickHideTarget(el) {
		if (!el) return null;
		const jiraCardSelectors = ['[data-issue-key]', '.ghx-issue', '.ghx-issue-content'];
		for (let n = el; n && n !== document.body; n = n.parentElement) {
			if (jiraCardSelectors.some((sel) => n.matches?.(sel))) return n;
		}
		return el;
	}

	// ---- get a stable Jira issue key from an element ----
	function getJiraIssueKey(el) {
		const node = el?.closest?.('[data-issue-key]');
		if (node) return node.getAttribute('data-issue-key') || null;
		// fallback: ABC-123 in text
		const text = el?.innerText || el?.textContent || '';
		const m = text.match(/\b[A-Z][A-Z0-9]+-\d+\b/);
		return m ? m[0] : null;
	}

	// ---- main hide action: persist key + add CSS rule ----
	async function hideAndPersist(sourceEl) {
		const target = pickHideTarget(sourceEl);
		if (!target || target === document.body || target === document.documentElement) return;

		const key = getJiraIssueKey(target);
		if (key) {
			const set = await loadSet();
			if (!set.has(key)) {
				set.add(key);
				await saveSet(set);
				addCssRuleForKey(key);
			}
			// Optional: also hide immediately if current node is still visible
			target.style.display = 'none';
			return;
		}

		// Non-Jira fallback: ephemeral
		target.style.display = 'none';
	}

	// ---- hook chrome context menu command ----
	chrome.runtime.onMessage.addListener((msg) => {
		if (msg && msg.type === 'HIDE_LAST_RIGHT_CLICKED') hideAndPersist(lastRightClicked);
	});

	// ---- inject into Jira’s own context menu (unchanged logic) ----
	function ensureMenuItem(menuContentEl) {
		if (!menuContentEl || menuContentEl.querySelector(`#${OUR_ITEM_ID}`)) return;

		const li = document.createElement('li');
		li.id = OUR_LI_ID;
		li.className = 'aui-list-item';

		const a = document.createElement('a');
		a.id = OUR_ITEM_ID;
		a.className = 'aui-list-item-link js-context-menu-action';
		a.href = '#';
		a.role = 'menuitem';
		a.tabIndex = -1;
		a.textContent = 'Hide this card';

		a.addEventListener('click', async (ev) => {
			ev.preventDefault();
			ev.stopPropagation();
			await hideAndPersist(lastRightClicked);
			closeJiraMenuHard();
		});

		li.appendChild(a);
		const ul = document.createElement('ul');
		ul.className = 'aui-list-section aui-first';
		ul.appendChild(li);

		const firstHeader = menuContentEl.querySelector('h5');
		if (firstHeader && firstHeader.nextSibling) {
			menuContentEl.insertBefore(ul, firstHeader.nextSibling);
		} else {
			menuContentEl.insertBefore(ul, menuContentEl.firstChild);
		}
	}

	function closeJiraMenuHard() {
		const layer =
			document.getElementById('gh-ctx-menu-trigger_drop') ||
			document.querySelector('.ajs-layer.box-shadow.active[role="menu"]') ||
			document.querySelector('.ajs-layer.active');

		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', bubbles: true }));

		if (layer) {
			try {
				layer.setAttribute('aria-hidden', 'true');
			} catch {}
			try {
				layer.classList.remove('active');
			} catch {}
			try {
				layer.style.display = 'none';
			} catch {}
		}
		document.documentElement.dispatchEvent(
			new MouseEvent('mousedown', { bubbles: true, button: 0 }),
		);
		document.documentElement.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 }));
	}

	// Watch for Jira context menu to inject our item
	const moMenu = new MutationObserver(() => {
		const menuContent = document.getElementById('gh-ctx-menu-content');
		const layer = document.getElementById('gh-ctx-menu-trigger_drop');
		const visible =
			layer && layer.classList.contains('active') && layer.getAttribute('aria-hidden') === 'false';
		if (menuContent && visible) ensureMenuItem(menuContent);
	});
	moMenu.observe(document.documentElement, { childList: true, subtree: true });

	// ---- on load: rebuild CSS rules from storage (this is the key!) ----
	(async function init() {
		const set = await loadSet();
		rebuildAllRules([...set]);
	})();

	// Optional: if Jira soft-navigates to another board path, switch namespace
	window.addEventListener('popstate', async () => {
		const set = await loadSet();
		rebuildAllRules([...set]);
	});
})();
