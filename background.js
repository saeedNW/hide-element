chrome.runtime.onInstalled.addListener(() => {
	chrome.contextMenus.create({
		id: 'hide-element',
		title: 'Hide this element',
		contexts: ['all'],
	});
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
	if (info.menuItemId === 'hide-element' && tab && tab.id) {
		chrome.tabs.sendMessage(tab.id, { type: 'HIDE_LAST_RIGHT_CLICKED' });
	}
});
