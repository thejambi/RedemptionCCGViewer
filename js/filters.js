/* Tap-to-filter chips (Rotation, card type, brigade, set) used by the newer
 * layouts. They narrow whatever the search box finds, and they ride along in
 * shared search links as their own parameters (lg, t, b, s). */

import { el, openSheet, closeSheet, isSheetOpen } from './sheet.js';

/* [value matched against the card, label] */
export const TYPE_CHIPS = [
	["Hero", "Heroes"],
	["GE", "GE"],
	["Evil Character", "Evil Characters"],
	["EE", "EE"],
	["Lost Soul", "Lost Souls"],
	["Dominant", "Dominants"]
];

const MORE_TYPES = [
	["Artifact", "Artifacts"],
	["Fortress", "Fortresses"],
	["Site", "Sites"],
	["City", "Cities"],
	["Covenant", "Covenants"],
	["Curse", "Curses"]
];

export const BRIGADE_COLORS = {
	"Blue": "#3b6fd8",
	"Clay": "#b0704b",
	"Gold": "#d4a72c",
	"Green": "#3f9a4f",
	"Purple": "#7a4bb0",
	"Red": "#c93a3a",
	"Silver": "#b9bec7",
	"Teal": "#2a9d9a",
	"White": "#f1efe8",
	"Black": "#2b2b2b",
	"Brown": "#7a5230",
	"Crimson": "#8c1c2e",
	"Gray": "#808080",
	"Orange": "#e07b28",
	"Pale Green": "#a8c98a",
	"Multi": "conic-gradient(#3b6fd8, #d4a72c, #3f9a4f, #c93a3a, #7a4bb0, #3b6fd8)"
};

const GOOD_BRIGADES = ["Blue", "Clay", "Gold", "Green", "Purple", "Red", "Silver", "Teal", "White"];
const EVIL_BRIGADES = ["Black", "Brown", "Crimson", "Gray", "Orange", "Pale Green"];

const LEGALITY_LABELS = { "": "Any", "Rotation": "Rotation", "Banned": "Banned" };

export var chipFilters = { legality: "", type: "", brigade: "", set: "" };

var setNames = [];
var onChangeHandler = function() {};
var resultCountForSheet = null;

export function initFilters(onChange) {
	onChangeHandler = onChange;
}

export function setSetNames(names) {
	setNames = names.filter(function(name) { return name; });
}

function changed() {
	renderChipRow();
	renderActiveFilters();
	onChangeHandler();
	if (isSheetOpen() && document.getElementById("filterSheetContent")) {
		openFilterSheet(true);
	}
}

function setFilter(key, value) {
	chipFilters[key] = value;
	changed();
}

function toggleFilter(key, value) {
	setFilter(key, chipFilters[key] === value ? "" : value);
}

export function resetFilters() {
	chipFilters = { legality: "", type: "", brigade: "", set: "" };
	changed();
}

export function anyChipFilterActive() {
	return !!(chipFilters.legality || chipFilters.type || chipFilters.brigade || chipFilters.set);
}

/* Rotation alone only narrows a search; the other filters can start one */
export function chipFiltersStartSearch() {
	return !!(chipFilters.type || chipFilters.brigade || chipFilters.set || chipFilters.legality === "Banned");
}

export function cardMatchesChips(card) {
	if (chipFilters.legality && card.legality !== chipFilters.legality) {
		return false;
	}
	if (chipFilters.type && !card.typeList.includes(chipFilters.type)) {
		return false;
	}
	if (chipFilters.brigade && !card.brigadeList.includes(chipFilters.brigade)) {
		return false;
	}
	if (chipFilters.set && card.officialSet !== chipFilters.set) {
		return false;
	}
	return true;
}

export function chipFiltersToUrlParams() {
	var params = "";
	if (chipFilters.legality) params += "&lg=" + encodeURIComponent(chipFilters.legality);
	if (chipFilters.type) params += "&t=" + encodeURIComponent(chipFilters.type);
	if (chipFilters.brigade) params += "&b=" + encodeURIComponent(chipFilters.brigade);
	if (chipFilters.set) params += "&s=" + encodeURIComponent(chipFilters.set);
	return params;
}

export function loadChipFiltersFromQuery(query) {
	function one(value) {
		return typeof value === "string" && value !== "undefined" ? value : "";
	}
	chipFilters.legality = LEGALITY_LABELS[one(query.lg)] ? one(query.lg) : "";
	chipFilters.type = one(query.t);
	chipFilters.brigade = one(query.b);
	chipFilters.set = one(query.s);
}

function typeLabel(value) {
	var all = TYPE_CHIPS.concat(MORE_TYPES);
	for (var i = 0; i < all.length; i++) {
		if (all[i][0] === value) {
			return all[i][1];
		}
	}
	return value;
}

export function brigadeDot(brigade) {
	var dot = el("span", { class: "dot", title: brigade, "aria-hidden": "true" });
	dot.style.background = BRIGADE_COLORS[brigade] || "#808080";
	return dot;
}

function chip(label, pressed, onClick, extraClass) {
	return el("button", {
		class: "chip" + (extraClass ? " " + extraClass : ""),
		type: "button",
		"aria-pressed": pressed ? "true" : "false",
		onclick: onClick
	}, [label]);
}

/* The scrolling chip row under the search box (Grid and List layouts) */
export function renderChipRow() {
	var row = document.getElementById("chipRow");
	if (!row) {
		return;
	}
	row.innerHTML = "";

	var rotation = chip("Rotation", chipFilters.legality === "Rotation", function() {
		toggleFilter("legality", "Rotation");
	});
	rotation.insertAdjacentHTML("afterbegin", '<svg class="chipCheck" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L19 7"></path></svg>');
	row.appendChild(rotation);
	row.appendChild(el("span", { class: "chipDivider", "aria-hidden": "true" }));

	TYPE_CHIPS.forEach(function(typeChip) {
		row.appendChild(chip(typeChip[1], chipFilters.type === typeChip[0], function() {
			toggleFilter("type", typeChip[0]);
		}));
	});

	var moreCount = (chipFilters.brigade ? 1 : 0) + (chipFilters.set ? 1 : 0)
		+ (chipFilters.legality === "Banned" ? 1 : 0)
		+ (chipFilters.type && !TYPE_CHIPS.some(function(t) { return t[0] === chipFilters.type; }) ? 1 : 0);
	var more = chip(moreCount ? "Filters · " + moreCount : "More filters", moreCount > 0, function() {
		openFilterSheet();
	}, "moreChip");
	more.setAttribute("aria-haspopup", "dialog");
	more.removeAttribute("aria-pressed");
	if (moreCount) {
		more.classList.add("chipActive");
	}
	row.appendChild(more);
}

/* Removable pills for the filters in use (Dock layout, and Classic when a
 * shared link carried filters) */
export function renderActiveFilters() {
	var box = document.getElementById("activeFilters");
	if (!box) {
		return;
	}
	box.innerHTML = "";
	var pills = [];
	if (chipFilters.legality) pills.push(["legality", LEGALITY_LABELS[chipFilters.legality]]);
	if (chipFilters.type) pills.push(["type", typeLabel(chipFilters.type)]);
	if (chipFilters.brigade) pills.push(["brigade", chipFilters.brigade]);
	if (chipFilters.set) pills.push(["set", chipFilters.set]);

	pills.forEach(function(pill) {
		var remove = el("button", {
			class: "pillRemove",
			type: "button",
			"aria-label": "Remove filter: " + pill[1],
			onclick: function() { setFilter(pill[0], ""); }
		});
		remove.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg>';
		box.appendChild(el("span", { class: "activePill" }, [
			pill[0] === "brigade" ? brigadeDot(pill[1]) : null,
			el("span", { text: pill[1] }),
			remove
		]));
	});
	box.hidden = pills.length === 0;
	document.documentElement.classList.toggle("hasActiveFilters", pills.length > 0);
}

export function updateFilterSheetCount(count, searchActive) {
	resultCountForSheet = searchActive ? count : null;
	var button = document.getElementById("filterSheetDone");
	if (button) {
		button.textContent = filterSheetDoneLabel();
	}
}

function filterSheetDoneLabel() {
	if (resultCountForSheet === null) {
		return "Done";
	}
	return "Show " + resultCountForSheet + (resultCountForSheet === 1 ? " card" : " cards");
}

function group(labelText, content, labelFor) {
	var label = labelFor
		? el("label", { class: "filterGroupLabel", for: labelFor, text: labelText })
		: el("span", { class: "filterGroupLabel", text: labelText });
	return el("div", { class: "filterGroup", role: labelFor ? null : "group", "aria-label": labelFor ? null : labelText }, [label, content]);
}

export function openFilterSheet(isRefresh) {
	var segmented = el("div", { class: "segmented" }, ["", "Rotation", "Banned"].map(function(value) {
		return el("button", {
			type: "button",
			"aria-pressed": chipFilters.legality === value ? "true" : "false",
			onclick: function() { setFilter("legality", value); }
		}, [LEGALITY_LABELS[value]]);
	}));

	var types = el("div", { class: "chipWrap" }, TYPE_CHIPS.concat(MORE_TYPES).map(function(typeChip) {
		return chip(typeChip[1], chipFilters.type === typeChip[0], function() {
			toggleFilter("type", typeChip[0]);
		});
	}));

	function brigadeChips(names) {
		return el("div", { class: "chipWrap" }, names.map(function(name) {
			var button = chip(name, chipFilters.brigade === name, function() {
				toggleFilter("brigade", name);
			});
			button.insertBefore(brigadeDot(name), button.firstChild);
			return button;
		}));
	}

	var setSelect = el("select", { id: "filterSheetSet", class: "sheetSelect" }, [
		el("option", { value: "", text: "Any set" })
	].concat(setNames.map(function(name) {
		return el("option", { value: name, text: name, selected: chipFilters.set === name });
	})));
	setSelect.addEventListener("change", function() {
		setFilter("set", setSelect.value);
	});

	var tip = el("p", { class: "sheetTip" });
	tip.innerHTML = 'Power search still works in the search box, like <code>t:hero, b:gold</code> or <code>ref:Kings 19</code>. Use <code>;</code> for a second search.';

	var content = el("div", { id: "filterSheetContent" }, [
		el("div", { class: "sheetHeader" }, [
			el("h2", { text: "Filters" }),
			el("button", { class: "textButton", type: "button", onclick: resetFilters }, ["Reset"])
		]),
		group("Legality", segmented),
		group("Type", types),
		group("Good brigades", brigadeChips(GOOD_BRIGADES)),
		group("Evil brigades", brigadeChips(EVIL_BRIGADES.concat(["Multi"]))),
		group("Set", setSelect, "filterSheetSet"),
		tip,
		el("button", { id: "filterSheetDone", class: "primaryButton wide", type: "button", "data-autofocus": isRefresh ? null : true, onclick: closeSheet }, [filterSheetDoneLabel()])
	]);

	var sheetEl = document.getElementById("sheet");
	var scrollTop = sheetEl ? sheetEl.scrollTop : 0;
	var focusedSelect = isRefresh && document.activeElement && document.activeElement.id === "filterSheetSet";
	var focusedText = isRefresh && !focusedSelect && document.activeElement ? document.activeElement.textContent : null;
	openSheet(content, "Filters");
	if (isRefresh) {
		/* Keep the panel where it was after redrawing it */
		sheetEl.scrollTop = scrollTop;
		if (focusedSelect) {
			setSelect.focus({ preventScroll: true });
		} else if (focusedText !== null) {
			var again = Array.prototype.find.call(content.querySelectorAll("button"), function(b) {
				return b.textContent === focusedText;
			});
			if (again) {
				again.focus({ preventScroll: true });
			}
		}
	}
}
