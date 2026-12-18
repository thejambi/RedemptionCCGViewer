/* A bottom sheet (a centered dialog on wide screens) shared by the card
 * detail view and the filter panel. */

var sheetLayer;
var sheet;
var lastFocus = null;
var onCloseHandler = null;

function getElements() {
	if (!sheetLayer) {
		sheetLayer = document.getElementById("sheetLayer");
		sheet = document.getElementById("sheet");
		sheetLayer.addEventListener("click", function(e) {
			if (e.target.closest("[data-close-sheet]")) {
				closeSheet();
			}
		});
		document.addEventListener("keydown", function(e) {
			if (e.key === "Escape" && !sheetLayer.hidden) {
				closeSheet();
			}
		});
	}
}

export function openSheet(contentEl, label, onClose) {
	getElements();
	if (sheetLayer.hidden) {
		lastFocus = document.activeElement;
	}
	onCloseHandler = onClose || null;
	sheet.innerHTML = "";
	sheet.setAttribute("aria-label", label);
	sheet.appendChild(contentEl);
	sheet.scrollTop = 0;
	sheetLayer.hidden = false;
	document.documentElement.classList.add("overlayOpen");
	var focusTarget = sheet.querySelector("[data-autofocus]") || sheet.querySelector("button, select, input, a[href]");
	if (focusTarget) {
		focusTarget.focus({ preventScroll: true });
	}
}

export function closeSheet() {
	getElements();
	if (sheetLayer.hidden) {
		return;
	}
	sheetLayer.hidden = true;
	sheet.innerHTML = "";
	document.documentElement.classList.remove("overlayOpen");
	var handler = onCloseHandler;
	onCloseHandler = null;
	if (handler) {
		handler();
	}
	if (lastFocus && document.contains(lastFocus)) {
		lastFocus.focus({ preventScroll: true });
	}
	lastFocus = null;
}

export function isSheetOpen() {
	getElements();
	return !sheetLayer.hidden;
}

/* Small helper for building elements without innerHTML (card text is data) */
export function el(tag, attrs, children) {
	var node = document.createElement(tag);
	if (attrs) {
		for (var key in attrs) {
			var value = attrs[key];
			if (value === null || value === undefined || value === false) {
				continue;
			}
			if (key === "class") {
				node.className = value;
			} else if (key === "text") {
				node.textContent = value;
			} else if (key.startsWith("on") && typeof value === "function") {
				node.addEventListener(key.slice(2).toLowerCase(), value);
			} else if (value === true) {
				node.setAttribute(key, "");
			} else {
				node.setAttribute(key, value);
			}
		}
	}
	if (children) {
		children.forEach(function(child) {
			if (child === null || child === undefined || child === false) {
				return;
			}
			node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
		});
	}
	return node;
}

export var closeIconSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg>';

export function closeButton(label, onClick) {
	var button = el("button", { class: "iconButton", type: "button", "aria-label": label, onclick: onClick });
	button.innerHTML = closeIconSvg;
	return button;
}
