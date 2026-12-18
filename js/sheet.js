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
		enableSwipeToClose(sheet, closeSheet);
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
	resetSwipe(sheet);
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

/* ---- Pull down to close (phone-size bottom sheets only) ---- */

var bottomSheetQuery = window.matchMedia ? window.matchMedia("(max-width: 699px)") : null;
var reducedMotionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

var DRAG_START_PX = 8;	// movement before a touch counts as a pull, so taps still work
var CLOSE_DISTANCE_PX = 110;	// pull at least this far...
var CLOSE_SPEED = 0.6;	// ...or flick faster than this (px per ms)

function backdropFor(panel) {
	return panel.parentElement.querySelector(".overlayBackdrop");
}

export function resetSwipe(panel) {
	panel.style.transition = "";
	panel.style.transform = "";
	var backdrop = backdropFor(panel);
	if (backdrop) {
		backdrop.style.transition = "";
		backdrop.style.opacity = "";
	}
}

export function enableSwipeToClose(panel, close) {
	var startY = 0;
	var lastY = 0;
	var lastTime = 0;
	var speed = 0;
	var tracking = false;
	var dragging = false;

	panel.addEventListener("touchstart", function(e) {
		if (e.touches.length !== 1 || !(bottomSheetQuery && bottomSheetQuery.matches)) {
			tracking = false;
			return;
		}
		/* Only a pull that starts with the panel scrolled to the top closes it;
		 * otherwise the touch just scrolls the panel as usual. */
		tracking = panel.scrollTop <= 0;
		dragging = false;
		startY = lastY = e.touches[0].clientY;
		lastTime = e.timeStamp;
		speed = 0;
	}, { passive: true });

	panel.addEventListener("touchmove", function(e) {
		if (!tracking) {
			return;
		}
		var y = e.touches[0].clientY;
		var distance = y - startY;
		if (!dragging) {
			if (distance < -DRAG_START_PX || panel.scrollTop > 0) {
				tracking = false;	// scrolling up through the panel
				return;
			}
			if (distance < DRAG_START_PX) {
				return;
			}
			dragging = true;
			panel.style.transition = "none";
		}
		e.preventDefault();	// keep the page and panel from scrolling while pulling
		var elapsed = e.timeStamp - lastTime;
		if (elapsed > 0) {
			speed = (y - lastY) / elapsed;
		}
		lastY = y;
		lastTime = e.timeStamp;

		var offset = Math.max(0, distance - DRAG_START_PX);
		panel.style.transform = "translateY(" + offset + "px)";
		var backdrop = backdropFor(panel);
		if (backdrop) {
			backdrop.style.transition = "none";
			backdrop.style.opacity = String(Math.max(0, 1 - offset / (panel.offsetHeight || 1)));
		}
	}, { passive: false });

	function endTouch() {
		if (!dragging) {
			tracking = false;
			return;
		}
		tracking = false;
		dragging = false;
		var offset = Math.max(0, lastY - startY - DRAG_START_PX);
		var backdrop = backdropFor(panel);
		var animate = !(reducedMotionQuery && reducedMotionQuery.matches);

		if (offset > CLOSE_DISTANCE_PX || speed > CLOSE_SPEED) {
			if (!animate) {
				close();
				resetSwipe(panel);
				return;
			}
			panel.style.transition = "transform 0.2s ease-in";
			panel.style.transform = "translateY(100%)";
			if (backdrop) {
				backdrop.style.transition = "opacity 0.2s ease-in";
				backdrop.style.opacity = "0";
			}
			setTimeout(function() {
				close();
				resetSwipe(panel);
			}, 200);
		} else {
			panel.style.transition = animate ? "transform 0.2s ease-out" : "none";
			panel.style.transform = "";
			if (backdrop) {
				backdrop.style.transition = animate ? "opacity 0.2s ease-out" : "none";
				backdrop.style.opacity = "";
			}
		}
	}

	panel.addEventListener("touchend", endTouch);
	panel.addEventListener("touchcancel", endTouch);
}
