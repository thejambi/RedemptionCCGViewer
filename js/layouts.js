/* Switchable page layouts. The chosen layout is saved in localStorage and
 * applied as <html data-layout="...">; the Grid card size likewise as
 * <html data-grid-size="...">. index.html applies both before first paint,
 * so keep the storage keys, ids and defaults here in step with it. */

import { copyTextToClipboard } from './rvData.js';
import { el, openSheet, closeButton, enableSwipeToClose, resetSwipe } from './sheet.js';
import { brigadeDot } from './filters.js';
import { buildShareUrl } from './rvMain.js';

export const LAYOUT_STORAGE_KEY = "rvLayout";
export const GRID_SIZE_STORAGE_KEY = "rvGridSize";

/* Until someone picks a layout: Dock on phone-width screens, else Grid.
 * Grid cards start Large until someone picks a card size. */
export function defaultLayout() {
	return window.matchMedia && window.matchMedia("(max-width: 699px)").matches ? "dock" : "grid";
}

export const GRID_SIZES = [
	{ id: "small", name: "Small" },
	{ id: "medium", name: "Medium" },
	{ id: "large", name: "Large" }
];
export const DEFAULT_GRID_SIZE = "large";

export const LAYOUTS = [
	{ id: "grid", name: "Grid", description: "Card images in a grid, in the size you pick. Tap a card for its details.", swatch: ["#1b1a18", "#e3c06a"] },
	{ id: "dock", name: "Dock", description: "Big cards, with search at the bottom for one-handed use.", swatch: ["#11161b", "#f0b54a"] },
	{ id: "classic", name: "Classic", description: "The original Redemption CCG Viewer look.", swatch: ["#3b3b39", "#cac8bf"] }
];

var currentLayout = "grid";
var currentGridSize = DEFAULT_GRID_SIZE;
var storage = null;
var onLayoutChange = function() {};

function isLayout(id) {
	return LAYOUTS.some(layout => layout.id === id);
}

export function initLayouts(localStorage, onChange) {
	storage = localStorage;
	onLayoutChange = onChange;

	var saved = null;
	try {
		saved = storage.getItem(LAYOUT_STORAGE_KEY);
	} catch (e) {}
	currentLayout = isLayout(saved) ? saved : defaultLayout();
	document.documentElement.setAttribute("data-layout", currentLayout);

	var savedSize = null;
	try {
		savedSize = storage.getItem(GRID_SIZE_STORAGE_KEY);
	} catch (e) {}
	currentGridSize = isGridSize(savedSize) ? savedSize : DEFAULT_GRID_SIZE;
	document.documentElement.setAttribute("data-grid-size", currentGridSize);

	renderLayoutChoices();

	var settingsButton = document.getElementById("settingsButton");
	var settingsLayer = document.getElementById("settingsLayer");
	settingsButton.onclick = function() {
		openSettings();
	};
	settingsLayer.addEventListener("click", function(e) {
		if (e.target.closest("[data-close-settings]")) {
			closeSettings();
		}
	});
	document.addEventListener("keydown", function(e) {
		if (e.key === "Escape" && !settingsLayer.hidden) {
			closeSettings();
		}
	});	enableSwipeToClose(document.getElementById("settingsPanel"), closeSettings);
}

function isGridSize(id) {
	return GRID_SIZES.some(size => size.id === id);
}

function setGridSize(id) {
	if (!isGridSize(id) || id === currentGridSize) {
		return;
	}
	currentGridSize = id;
	document.documentElement.setAttribute("data-grid-size", id);
	try {
		storage.setItem(GRID_SIZE_STORAGE_KEY, id);
	} catch (e) {}
	renderGridSizeChoices();
}

export function getLayout() {
	return currentLayout;
}

export function setLayout(id) {
	if (!isLayout(id) || id === currentLayout) {
		return;
	}
	currentLayout = id;
	document.documentElement.setAttribute("data-layout", id);
	try {
		storage.setItem(LAYOUT_STORAGE_KEY, id);
	} catch (e) {}
	renderGridSizeChoices();
	onLayoutChange(id);
}

function renderLayoutChoices() {
	var fieldset = document.getElementById("layoutChoices");
	fieldset.querySelectorAll(".layoutOption").forEach(option => option.remove());
	LAYOUTS.forEach(function(layout) {
		var input = el("input", {
			type: "radio",
			name: "layout",
			value: layout.id,
			id: "layout-" + layout.id,
			checked: layout.id === currentLayout
		});
		input.addEventListener("change", function() {
			if (input.checked) {
				setLayout(layout.id);
			}
		});
		var swatch = el("span", { class: "layoutSwatch", "aria-hidden": "true" }, [el("span")]);
		swatch.style.background = layout.swatch[0];
		swatch.firstChild.style.background = layout.swatch[1];
		fieldset.appendChild(el("label", { class: "layoutOption", for: "layout-" + layout.id }, [
			input,
			swatch,
			el("span", { class: "layoutText" }, [
				el("span", { class: "layoutName", text: layout.name }),
				el("span", { class: "layoutDesc", text: layout.description })
			])
		]));
	});
}

/* Card size, shown in Settings while the Grid layout is in use */
function renderGridSizeChoices() {
	var fieldset = document.getElementById("gridSizeChoices");
	fieldset.hidden = currentLayout !== "grid";
	var group = fieldset.querySelector(".segmented");
	group.innerHTML = "";
	GRID_SIZES.forEach(function(size) {
		group.appendChild(el("button", {
			type: "button",
			"aria-pressed": size.id === currentGridSize ? "true" : "false",
			onclick: function() { setGridSize(size.id); }
		}, [size.name]));
	});
}

var settingsReturnFocus = null;

function openSettings() {
	var settingsLayer = document.getElementById("settingsLayer");
	settingsReturnFocus = document.activeElement;
	renderLayoutChoices();
	renderGridSizeChoices();
	resetSwipe(document.getElementById("settingsPanel"));
	settingsLayer.hidden = false;
	document.documentElement.classList.add("overlayOpen");
	document.getElementById("settingsButton").setAttribute("aria-expanded", "true");
	var checked = settingsLayer.querySelector("input:checked");
	if (checked) {
		checked.focus({ preventScroll: true });
	}
}

function closeSettings() {
	var settingsLayer = document.getElementById("settingsLayer");
	settingsLayer.hidden = true;
	document.documentElement.classList.remove("overlayOpen");
	var settingsButton = document.getElementById("settingsButton");
	settingsButton.setAttribute("aria-expanded", "false");
	(settingsReturnFocus && document.contains(settingsReturnFocus) ? settingsReturnFocus : settingsButton).focus({ preventScroll: true });
}

/* ---- Card results, one renderer per layout ---- */

export function renderCard(card) {
	switch (currentLayout) {
		case "grid": return renderGridCard(card);
		case "dock": return renderDockCard(card);
		default: return card.getResultListDiv(true);
	}
}

function cardImage(card, className, alt) {
	var img = el("img", {
		class: className,
		src: card.getImageUrl(),
		alt: alt === undefined ? card.name : alt,
		loading: "lazy",
		decoding: "async"
	});
	img.addEventListener("error", function() {
		img.classList.add("imageMissing");
	});
	return img;
}

function subLine(card) {
	return [card.type, card.officialSet || card.set].filter(part => part).join(" · ");
}

function renderGridCard(card) {
	return el("button", {
		class: "gridCard",
		type: "button",
		"aria-haspopup": "dialog",
		onclick: function() { openCardDetail(card); }
	}, [
		cardImage(card, "cardImg", ""),
		el("span", { class: "gridCardName", text: card.name })
	]);
}

function renderDockCard(card) {
	var text = null;
	var toggle = el("button", {
		class: "pillButton",
		type: "button",
		"aria-expanded": "false"
	}, ["Text"]);
	var wrapper = el("div", { class: "dockCard" }, [
		el("button", {
			class: "dockImageButton",
			type: "button",
			"aria-label": "Open " + card.name,
			"aria-haspopup": "dialog",
			onclick: function() { openCardDetail(card); }
		}, [cardImage(card, "cardImg", "")]),
		el("div", { class: "dockInfo" }, [
			el("span", { class: "dockTitle" }, [
				el("span", { class: "dockName", text: card.name }),
				el("span", { class: "dockSub", text: subLine(card) })
			]),
			toggle
		])
	]);
	toggle.addEventListener("click", function() {
		var open = toggle.getAttribute("aria-expanded") === "true";
		toggle.setAttribute("aria-expanded", open ? "false" : "true");
		toggle.textContent = open ? "Text" : "Hide text";
		if (open) {
			text.remove();
			return;
		}
		if (!text) {
			text = el("div", { class: "dockText" }, [
				card.specialAbility ? el("p", { text: card.specialAbility }) : null,
				el("p", { class: "muted", text: [card.strength || card.toughness ? card.strength + "/" + card.toughness : "", card.brigade, card.reference].filter(part => part).join(" · ") })
			]);
		}
		wrapper.appendChild(text);
	});
	return wrapper;
}

/* ---- Card detail sheet ---- */

function fact(label, valueNode) {
	return el("div", { class: "fact" }, [
		el("dt", { text: label }),
		el("dd", null, [valueNode])
	]);
}

export function openCardDetail(card) {
	var brigade = card.brigadeList.length
		? el("span", { class: "brigadeNames" }, card.brigadeList.map(function(name) {
			return el("span", { class: "brigadeName" }, [brigadeDot(name), name]);
		}))
		: el("span", { class: "muted", text: "None" });

	var facts = [
		fact("Type", document.createTextNode(card.type || "—")),
		fact("Brigade", brigade),
		card.strength || card.toughness ? fact("Strength / Toughness", document.createTextNode(card.strength + "/" + card.toughness)) : null,
		fact("Set", document.createTextNode([card.officialSet, card.set ? "(" + card.set + ")" : ""].filter(part => part).join(" "))),
		card.identifier ? fact("Identifiers", document.createTextNode(card.identifier)) : null,
		card.legality ? fact("Legality", document.createTextNode(card.legality)) : null
	];

	var linkButton = el("button", { class: "primaryButton", type: "button" }, ["Copy card link"]);
	linkButton.addEventListener("click", function() {
		copyTextToClipboard(buildShareUrl("IF:" + card.imgFile, true), linkButton);
	});
	var imageButton = el("button", { class: "secondaryButton", type: "button" }, ["Copy image link"]);
	imageButton.addEventListener("click", function() {
		copyTextToClipboard(card.getImageUrl(), imageButton);
	});

	var content = el("div", { class: "cardDetail" }, [
		el("div", { class: "sheetHeader" }, [
			el("h2", { text: card.name }),
			closeButton("Close", function() {
				document.querySelector("#sheetLayer [data-close-sheet]").click();
			})
		]),
		el("a", { href: card.getImageUrl(), target: "_blank", rel: "noopener", class: "detailImgLink", "aria-label": "Open full-size image" }, [
			cardImage(card, "detailImg", card.name + " card image")
		]),
		el("dl", { class: "facts" }, facts),
		card.specialAbility ? el("p", { class: "detailAbility", text: card.specialAbility }) : null,
		el("p", { class: "detailMeta", text: [card.reference, card.rarity, card.artist ? "Art: " + card.artist : ""].filter(part => part).join(" · ") }),
		el("div", { class: "sheetActions" }, [linkButton, imageButton])
	]);
	openSheet(content, card.name);
}
