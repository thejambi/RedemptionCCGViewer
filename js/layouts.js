/* Switchable page layouts. The chosen layout is saved in localStorage and
 * applied as <html data-layout="..."> (index.html applies it before first
 * paint, so keep LAYOUT_STORAGE_KEY and DEFAULT_LAYOUT in step with it). */

import { copyTextToClipboard } from './rvData.js';
import { el, openSheet, closeButton } from './sheet.js';
import { brigadeDot } from './filters.js';
import { buildShareUrl } from './rvMain.js';

export const LAYOUT_STORAGE_KEY = "rvLayout";
export const DEFAULT_LAYOUT = "grid";

export const LAYOUTS = [
	{ id: "grid", name: "Grid", description: "Card images two or more across. Tap a card for its details.", swatch: ["#1b1a18", "#e3c06a"] },
	{ id: "list", name: "List", description: "Rows to scan quickly. Tap a row to show its text.", swatch: ["#f5f3ee", "#2c5a99"] },
	{ id: "dock", name: "Dock", description: "Big cards, with search at the bottom for one-handed use.", swatch: ["#11161b", "#f0b54a"] },
	{ id: "classic", name: "Classic", description: "The original Redemption CCG Viewer look.", swatch: ["#3b3b39", "#cac8bf"] }
];

var currentLayout = DEFAULT_LAYOUT;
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
	currentLayout = isLayout(saved) ? saved : DEFAULT_LAYOUT;
	document.documentElement.setAttribute("data-layout", currentLayout);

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
	});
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

var settingsReturnFocus = null;

function openSettings() {
	var settingsLayer = document.getElementById("settingsLayer");
	settingsReturnFocus = document.activeElement;
	renderLayoutChoices();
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
		case "list": return renderListCard(card);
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

function brigadeDots(card) {
	return el("span", { class: "dots" }, card.brigadeList.map(brigadeDot));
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

function renderListCard(card) {
	var detail = null;
	var row = el("button", {
		class: "listRow",
		type: "button",
		"aria-expanded": "false"
	}, [
		cardImage(card, "listThumb", ""),
		el("span", { class: "listText" }, [
			el("span", { class: "listName", text: card.name }),
			el("span", { class: "listSub", text: subLine(card) }),
			el("span", { class: "listStats" }, [
				brigadeDots(card),
				card.strength || card.toughness ? el("span", { class: "stats", text: card.strength + "/" + card.toughness }) : null
			])
		])
	]);
	row.insertAdjacentHTML("beforeend", '<svg class="chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg>');

	var wrapper = el("div", { class: "listCard" }, [row]);
	row.addEventListener("click", function() {
		var open = row.getAttribute("aria-expanded") === "true";
		row.setAttribute("aria-expanded", open ? "false" : "true");
		if (open) {
			detail.remove();
			return;
		}
		if (!detail) {
			detail = el("div", { class: "listDetail" }, [
				el("button", {
					class: "listDetailImageButton",
					type: "button",
					"aria-label": "Open " + card.name,
					onclick: function() { openCardDetail(card); }
				}, [cardImage(card, "listDetailImg", "")]),
				el("div", { class: "listDetailText" }, [
					card.specialAbility ? el("p", { text: card.specialAbility }) : null,
					card.identifier ? el("p", { class: "muted", text: "Identifiers: " + card.identifier }) : null,
					el("p", { class: "muted", text: [card.reference, card.rarity].filter(part => part).join(" · ") }),
					el("button", {
						class: "textButton",
						type: "button",
						onclick: function() { openCardDetail(card); }
					}, ["Open card"])
				])
			]);
		}
		wrapper.appendChild(detail);
	});
	return wrapper;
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
