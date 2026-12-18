import { compressToEncodedURIComponent } from 'lz-string';

import { Card } from './Card.js';
import { LocalStorage } from './LocalStorage.js';
import { QueryString, compressSearchForShareLink, copyTextToClipboard, debug, setDebugOn } from './rvData.js';
import { debugOn } from './rvData';
import { versionNumber } from './version.js';
import { initLayouts, getLayout, renderCard } from './layouts.js';
import { initFilters, renderChipRow, renderActiveFilters, setSetNames, cardMatchesChips,
	chipFiltersStartSearch, chipFiltersToUrlParams, loadChipFiltersFromQuery,
	updateFilterSheetCount, openFilterSheet } from './filters.js';

/* Redemption CCG Viewer Main */

/* Card data and images come from Land of Redemption (landofredemption.com,
 * github.com/timothestes/landofredemption). Their cardData.json is built from
 * the Lackey carddata.txt plus newer sets (e.g. End of Times) and fixes. */
export var cardDataUrl = "https://raw.githubusercontent.com/timothestes/landofredemption/main/lib/cards/generated/cardData.json";
export var cardImageBaseUrl = "https://qrpnuz0u6exnvyt8.public.blob.vercel-storage.com/card-images/";

/* Previous source: Lackey plugin data (no longer kept up to date). Still
 * loadable with the search command:
 * CARDDATA:https://jalstad.github.io/RedemptionLackeyCCG/RedemptionQuick/sets/carddata.txt */

/* For Testing: */
var cardDataUrlPrev = "file:///Users/zach/Programming/GitHub/RedemptionLackeyCCG/RedemptionQuick/sets/carddata.txt";
var cardImageBaseUrlPrev = "file:///Users/zach/Programming/GitHub/RedemptionLackeyCCG/RedemptionQuick/sets/setimages/general/";
/* --- */

export var nameOnlyClass = "nameOnly";

var cardListText = "";	// carddata.txt contents, when loading Lackey data
var cardListJson = null;	// cardData.json contents, when loading LoR data
var cardFilterTextBox;
var filterEchoDiv;
var resultList;
var baseUrl;
var localStorage;
var cardList = [];
var currentlyFiltering = false;
var cardsLoaded = false;
var applyAlphaSort = false;

var cardsPerPage = 20; // Number of cards to load per scroll
var loadedCards = 0; // Counter to track how many cards are loaded so far

var copyLinkButton;
var searchLinkUrl;

/* Module scripts run after the page is parsed, so start right away */
(function init() {
	cardFilterTextBox = document.getElementById("cardFilterTextBox");
	resultList = document.getElementById("resultList");
	filterEchoDiv = document.getElementById("filterEcho");
	localStorage = new LocalStorage().storage;

	setBaseUrl();

	initLayouts(localStorage, function() {
		updateSearchBoxForLayout();
		filterCards();
	});
	initFilters(function() {
		updateSearchLinkUrl();
		filterCards();
	});
	loadChipFiltersFromQuery(QueryString);
	renderChipRow();
	renderActiveFilters();

	loadCardListText();

	prepareCardFilterTextBox();

	if (QueryString.f) {
		cardFilterTextBox.value = QueryString.f;
	}
	updateSearchBoxForLayout();

	document.getElementById("clearSearchButton").onclick = function() {
		cardFilterTextBox.value = "";
		cardFilterTextBox.focus();
		updateClearSearchButton();
		updateSearchLinkUrl();
		filterCards();
	};

	document.getElementById("dockFilterButton").onclick = function() {
		openFilterSheet();
	};

	document.getElementById("siteHeading").onclick = function(e){
		window.location.href = baseUrl;
	};

	copyLinkButton = document.getElementById("copyLinkButton");

	copyLinkButton.onclick = function() {
		copyTextToClipboard(searchLinkUrl, copyLinkButton);
	};

	populateDropdowns();

	document.getElementById("toggleFilterMenuButton").onclick = function() {
		toggleFilterMenu();
	};

	document.getElementById("addFilterButton").onclick = function() {
		addAdditionalFilter();
	};

	document.getElementById("clearFiltersButton").onclick = function() {
		clearFilters();
	};

	// Add event listeners to filter inputs to apply filters automatically
	document.querySelectorAll('.filterInput').forEach(input => {
		input.addEventListener('input', applyFilter);
	});

	cardFilterChanged();
})();

// Function to display the version number
function showVersionNumber() {
	var versionDiv = document.createElement("div");
	versionDiv.id = "versionNumber";
	versionDiv.style.position = "fixed";
	versionDiv.style.bottom = "10px";
	versionDiv.style.right = "10px";
	versionDiv.style.backgroundColor = "rgba(0, 0, 0, 0.5)";
	versionDiv.style.color = "white";
	versionDiv.style.padding = "5px";
	versionDiv.style.borderRadius = "5px";
	versionDiv.innerText = "Version: " + versionNumber;
	document.body.appendChild(versionDiv);
}

// Function to hide the version number
function hideVersionNumber() {
	var versionDiv = document.getElementById("versionNumber");
	if (versionDiv) {
		versionDiv.remove();
	}
}

function setBaseUrl() {
	baseUrl = window.location.href.split(/[?#]/)[0];
}

function updateSearchBoxForLayout() {
	cardFilterTextBox.placeholder = getLayout() === "classic" ? "" : "Search cards (try b:green, t:hero)";
	updateClearSearchButton();
}

function updateClearSearchButton() {
	document.getElementById("clearSearchButton").hidden = cardFilterTextBox.value === "";
}

function prepareCardFilterTextBox() {
	cardFilterTextBox.oninput = function(e){
		updateClearSearchButton();
		cardFilterChanged();
	};
	cardFilterTextBox.onkeypress = function(e){
		var code = (e.keyCode ? e.keyCode : e.which);
		 if(code == 13) {
		   cardFilterChanged();
		 }
	};
}

function loadCardListText() {
	debug("Loading card list text...");
	var isJson = isJsonCardDataUrl(cardDataUrl);
	fetch(cardDataUrl)
		.then(response => {
			if (!response.ok) {
				throw new Error("HTTP " + response.status + " for " + cardDataUrl);
			}
			return isJson ? response.json() : response.text();
		})
		.then(data => {
			if (isJson) {
				cardListJson = data;
				cardListText = "";
			} else {
				cardListText = data;
				cardListJson = null;
			}
			processCardList();
			cardsLoaded = true;
			populateDropdowns(); // Populate dropdowns after processing card list
			filterCards(); // Show results for any search typed (or linked) while loading
		})
		.catch(error => {
			console.error('Error fetching card data:', error);
			resultList.innerHTML = "";
			var errorDiv = document.createElement("div");
			errorDiv.className = "statusMessage";
			errorDiv.innerText = "Couldn't load the card list. Check your connection and reload the page.";
			resultList.appendChild(errorDiv);
		});
}

function processCardList() {
	debug("Processing card list...");
	cardList = [];
	if (cardListJson) {
		cardListJson.forEach(cardObj => {
			if (cardObj && cardObj.name) {
				cardList.push(new Card(cardObj));
			}
		});
	} else {
		var lines = cardListText.split("\n");
		for (var i in lines) {
			var line = lines[i];
			if (i > 0 && line && line.trim() !== "") {
				cardList.push(new Card(line));
			}
		}
	}

	if (applyDeckSort) {
		applyDeckSortToCardsList(cardList);
	} else if (applyAlphaSort) {
		applyAlphaSortToCardsList(cardList);
	}
}

var timeoutId;
var filterTimeoutWait = 250;
function cardFilterChanged() {
	clearTimeout(timeoutId);
	debug("timeout cleared");
	timeoutId = setTimeout(function() {
		if (!currentlyFiltering) {
			updateSearchLinkUrl();
			filterCards();
		}
	}, filterTimeoutWait);
}

export function buildShareUrl(filterText, skipChipFilters) {
	var urlParams = "f=" + encodeURIComponent(filterText.trim());
	if (!skipChipFilters) {
		urlParams += chipFiltersToUrlParams();
	}
	if (compressSearchForShareLink) {
		urlParams = compressToEncodedURIComponent(urlParams);
	}
	return baseUrl + "?" + urlParams;
}

function updateSearchLinkUrl() {
	searchLinkUrl = buildShareUrl(cardFilterTextBox.value);
}

var requiredFilterLength = 3;
var applyDeckSort = true;
function filterCards() {
	var filterTextOrig = cardFilterTextBox.value.trim();
	var filterTextFull = cardFilterTextBox.value.trim().toUpperCase();
	filterEchoDiv.innerText = filterTextFull;
	
	var filterTextList = filterTextFull.split(";");
	debug(filterTextList);

	var resultCards = [];
	var textSearchActive = filterTextList.some(text => text.length >= requiredFilterLength);
	var searchActive = textSearchActive || chipFiltersStartSearch();

	/* Text Box Commands */
	for (var filterTextIndex in filterTextList) {
		var filterText = filterTextList[filterTextIndex];
		if ("SORT:DECK" === filterText) {
			applyDeckSort = true;
			applyAlphaSort = false;

			processCardList();
		}
		if ("SORT:ALPHA" === filterText) {
			applyAlphaSort = true;
			applyDeckSort = false;

			processCardList();
		}
		if ("SORT:OFF" === filterText) {
			applyDeckSort = false;
			applyAlphaSort = false;

			processCardList();
		}
		if ("DEBUG:ON" === filterText) {
			setDebugOn(true);
			showVersionNumber();
		} else if ("DEBUG:OFF" === filterText) {
			setDebugOn(false);
			hideVersionNumber();
		}
		if (filterText.includes("CARDDATA:")) {
			var newCardDataUrl = filterTextOrig.substring(filterTextOrig.indexOf(":") + 1);
			setCardDataLocation(newCardDataUrl);
		}
	}

	for (var i in cardList) {
		var card = cardList[i];
		if (!cardMatchesChips(card)) {
			continue;
		}
		if (!textSearchActive) {
			if (searchActive) {
				resultCards.push(card);
			}
			continue;
		}
		for (var filterTextIndex in filterTextList) {
			var filterText = filterTextList[filterTextIndex];
			if (filterText.length >= requiredFilterLength
					&& cardMatchesFilterText(card, filterText)) {
				resultCards.push(card);
				break;	// Break out of filters loop, skip to next card
			}
		}
	}

	showResultCount(resultCards.length, searchActive);
	updateFilterSheetCount(resultCards.length, searchActive);
	renderActiveFilters();

	// Initialize the scroll loading
	loadedCards = 0;
	resultList.innerHTML = ''; // Clear the current list
	currentResultCards = resultCards;
	window.onscroll = function() {
		if ((window.innerHeight + window.scrollY) >= document.body.offsetHeight - 400) {
			loadMoreCards();
		}
	};

	if (!cardsLoaded && searchActive) {
		resultList.appendChild(statusMessage("Loading cards…"));
		return;
	}
	if (resultCards.length === 0) {
		if (searchActive) {
			resultList.appendChild(statusMessage("No cards match. Try fewer words, or remove a filter."));
		}
		const aboutDiv = getAboutDiv();
		aboutDiv.id = "aboutDiv";
		resultList.appendChild(aboutDiv);
		return;
	}
	loadMoreCards();
}

var currentResultCards = [];

function statusMessage(text) {
	var div = document.createElement("div");
	div.className = "statusMessage";
	div.innerText = text;
	return div;
}

function showResultCount(count, searchActive) {
	var countSpan = document.getElementById("resultCount");
	if (!cardsLoaded) {
		countSpan.innerText = "";
	} else if (!searchActive) {
		countSpan.innerText = "";
	} else {
		countSpan.innerText = count === 1 ? "1 card" : count.toLocaleString() + " cards";
	}
	document.getElementById("resultsMeta").classList.toggle("hasResults", searchActive);
}

// Function to load more cards
function loadMoreCards() {
	var resultCards = currentResultCards;
	// Keep loading while the page is too short to scroll (wide screens)
	for (var round = 0; round < 10 && loadedCards < resultCards.length; round++) {
		var end = loadedCards + cardsPerPage;
		for (var i = loadedCards; i < end && i < resultCards.length; i++) {
			resultList.appendChild(renderCard(resultCards[i]));
		}
		loadedCards = Math.min(end, resultCards.length);
		if (document.body.offsetHeight > window.innerHeight + 400) {
			break;
		}
	}

	// Stop scroll event listener if all cards are loaded
	if (loadedCards >= resultCards.length) {
		window.onscroll = null;
	}
}

// Define custom orders for .type within .set and .brigade
const typeOrderWithinSet = [
	"Dominant", "Artifact", "Covenant", "Curse", "City", "Fortress", "Site",
	"Lost Soul", "DAC", "Hero/Evil Character", "DAE", "GE/EE", "Hero/GE"
];

const typeOrderWithinBrigade = [
	"Hero", "GE", "Evil Character", "EE"
];

const goodTypes = [ "Hero", "GE" ];
const evilTypes = [ "Evil Character", "EE" ];

function applyDeckSortToCardsList(cardList) {
	debug("SORTING!");
	// Sorting function
	cardList.sort((a, b) => {
		// Sort rotation cards to top
		if (a.legality > b.legality) return -1;
		if (a.legality < b.legality) return 1;

		// 1. Sort by .set (alphabetical)
		if (a.set < b.set) return -1;
		if (a.set > b.set) return 1;

		// 2. Sort by .type within .set (based on custom priority)
		let aTypeSetOrder = typeOrderWithinSet.indexOf(a.type);
		let bTypeSetOrder = typeOrderWithinSet.indexOf(b.type);
		if (aTypeSetOrder === -1) {
			aTypeSetOrder = 99;
		}
		if (bTypeSetOrder === -1) {
			bTypeSetOrder = 99;
		}
		if (aTypeSetOrder !== bTypeSetOrder) {
			// Sort according to the custom order
			return aTypeSetOrder - bTypeSetOrder;
		}

		// Next sort Good before bad
		let aGood = goodTypes.indexOf(a.type) >= 0 ? 1 : 2;
		let bGood = goodTypes.indexOf(b.type) >= 0 ? 1 : 2;
		if (aGood !== bGood) {
			return aGood - bGood;
		}

		// 3. Sort by .brigade (alphabetical)
		if (a.brigade < b.brigade) return -1;
		if (a.brigade > b.brigade) return 1;

		// 4. Sort by .type within .brigade (based on custom priority)
		const aTypeBrigadeOrder = typeOrderWithinBrigade.indexOf(a.type);
		const bTypeBrigadeOrder = typeOrderWithinBrigade.indexOf(b.type);
		if (aTypeBrigadeOrder !== bTypeBrigadeOrder) {
			// If either is not in the custom order, they will be treated as having lower priority
			return aTypeBrigadeOrder - bTypeBrigadeOrder;
		}

		// Sort by name last
		if (a.name < b.name) return -1;
		if (b.name < a.name) return 1;
		
		return 0;
	});
}

function applyAlphaSortToCardsList(cardList) {
	debug("SORTING!");
	// Sorting function
	cardList.sort((a, b) => {
		// Sort by name
		if (a.name < b.name) return -1;
		if (b.name < a.name) return 1;
		return 0;
	});
}

function cardMatchesFilterText(card, filterText) {
	var filterTextChunks = filterText.trim().split(",");
	var chunkFound = false;
	for (var chunkIndex in filterTextChunks) {
		var filterTextChunk = filterTextChunks[chunkIndex].trim();
		if (filterTextChunk.includes(":")) {
			var colonIndex = filterTextChunk.indexOf(":");
			var cardPartStr = filterTextChunk.slice(0, colonIndex);
			if (filterTextChunk.length > colonIndex) {
				var matchValueStr = filterTextChunk.slice(colonIndex + 1);
				var cardPartValue = card.dataLine;
				switch (cardPartStr.toUpperCase()) {
					case "NAME":
					case "N":
						cardPartValue = card.name;
						break;
					case "SET":
					case "S":
						cardPartValue = card.set;
						break;
					case "SETNAME":
						cardPartValue = card.officialSet;
						break;
					case "IMGFILE":
					case "IF":
						cardPartValue = card.imgFile;
						break;
					case "TYPE":
					case "T":
						cardPartValue = card.type;
						break;
					case "BRIGADE":
					case "B":
						cardPartValue = card.brigade;
						break;
					case "STRENGTH":
					case "X/":
						cardPartValue = card.strength;
						break;
					case "TOUGHNESS":
					case "/X":
						cardPartValue = card.toughness;
						break;
					case "CLASS":
					case "C":
						cardPartValue = card.class;
						break;
					case "IDENTIFIER":
					case "I":
						cardPartValue = card.identifier;
						break;
					case "ABILITY":
					case "A":
						cardPartValue = card.specialAbility;
						break;
					case "RARITY":
					case "R":
						cardPartValue = card.rarity;
						break;
					case "REFERENCE":
					case "REF":
						cardPartValue = card.reference;
						break;
					case "TESTAMENT":
					case "TST":
					case "TEST":
						cardPartValue = card.testament;
						break;
					case "ALIGNMENT":
						cardPartValue = card.alignment;
						break;
					case "ARTIST":
					case "ART":
						cardPartValue = card.artist;
						break;
					case "LEGALITY":
					case "L":
						cardPartValue = card.legality;
						if (matchValueStr === "R") {
							matchValueStr = "ROTATION";
						} else if (matchValueStr === "B") {
							matchValueStr = "BANNED";
						}
						break;
					default:
						break;
				}
				if (cardPartValue === undefined) {
					debug("No value to match on for card: ");
					debug(card);
				} else {
					chunkFound = cardPartValue.toUpperCase().includes(matchValueStr);
				}
			}
		} else {
			chunkFound = card.dataLine.toUpperCase().includes(filterTextChunk);
		}
		if (!chunkFound) {
			return false;
		}
	}
	return chunkFound;
}

function getAboutDiv() {
	var theDiv = document.createElement("div");
	theDiv.innerHTML = "Search for cards based on name, set, ability, and more. Use <strong>,</strong> to add another criteria (so, search for <strong>Adam,Fall of Man</strong> to find cards that match both \"Fall of Man\" and \"Adam\"). Use <strong>;</strong> to add another search."
		+ "<br /><p>You can also search certain parts of cards. Begin a part of your search with any of the following to search in that part of the card.</p><p>Name: (or N:) <br />Set: (or S:) <br />Type: (or T:) <br />Brigade: (or B:) <br />Strength: (or X/:) <br />Toughness: (or /X:) <br />Class: (or C:) <br />Identifier: (or I:) <br />Ability: (or A:) <br />Rarity: (or R:) <br />Reference: (or Ref:) <br />Alignment: <br />Artist: (or Art:) <br />Legality (or L:) (r, rotation, b, banned) - see rotation legal cards with l:r<br />[Special filter] Testament: (or tst:) <i>OT</i> or <i>NT</i> ";
		// + "<br />[Special sort] Sort:deck (Sort cards by type for a deck listing) "
		+ "</p>"
		+ "<p>Some examples... <br />Type:Dominant,Brigade:Good <br />Type:Hero,Ability:Lost Soul <br />ref:Kings 19</p>"
		+ "<p class='dataCredit'>Card data and images from <a href='https://landofredemption.com' target='_blank' rel='noopener'>Land of Redemption</a>.</p>";
	return theDiv;
}

function toggleLocalTesting() {
	setDebugOn(true);
	
	var newCardDataUrl = cardDataUrlPrev;
	cardDataUrlPrev = cardDataUrl;
	cardDataUrl = newCardDataUrl;

	var newImageUrl = cardImageBaseUrlPrev;
	cardImageBaseUrlPrev = cardImageBaseUrl;
	cardImageBaseUrl = newImageUrl;

	debug("Card Data Url: " + cardDataUrl);
	debug("Card Image Url: " + cardImageBaseUrl);
	loadCardListText();
}

function setCardDataLocation(newCardDataUrl) {
	currentlyFiltering = true;
	var isLackeyData = newCardDataUrl.endsWith('carddata.txt');
	var isJsonData = isJsonCardDataUrl(newCardDataUrl);
	if ((isLackeyData || isJsonData) && cardDataUrl !== newCardDataUrl) {
		debug("Loading new card data...");
		cardDataUrlPrev = cardDataUrl;
		cardDataUrl = newCardDataUrl;

		if (isLackeyData) {
			/* Lackey data keeps its images next to carddata.txt */
			var newImageUrl = newCardDataUrl.replace('carddata.txt', 'setimages/general/');
			cardImageBaseUrlPrev = cardImageBaseUrl;
			cardImageBaseUrl = newImageUrl;
		}

		loadCardListText();
	}
	currentlyFiltering = false;
}

function isJsonCardDataUrl(url) {
	return url.split(/[?#]/)[0].toLowerCase().endsWith('.json');
}

// Function to toggle the filter menu visibility
function toggleFilterMenu() {
	var filterMenu = document.getElementById("filterMenu");
	if (filterMenu.classList.contains("show")) {
		filterMenu.classList.remove("show");
		setTimeout(() => {
			filterMenu.style.display = "none";
		}, 500); // Match the transition duration
	} else {
		filterMenu.style.display = "block";
		setTimeout(() => {
			filterMenu.classList.add("show");
		}, 10); // Small delay to trigger the transition
	}
}

// Function to apply filters from the filter menu
function applyFilter() {
	var filterName = document.getElementById("filterName").value.trim();
	var filterIdentifier = document.getElementById("filterIdentifier").value.trim();
	var filterAbility = document.getElementById("filterAbility").value.trim();
	var filterSetName = document.getElementById("filterSetName").value.trim();
	var filterType = document.getElementById("filterType").value.trim();
	var filterBrigade = document.getElementById("filterBrigade").value.trim();
	var filterRarity = document.getElementById("filterRarity").value.trim();
	var filterLegality = document.getElementById("filterLegality").value.trim();

	var filters = [];
	if (filterName) filters.push("NAME:" + filterName);
	if (filterIdentifier) filters.push("IDENTIFIER:" + filterIdentifier);
	if (filterAbility) filters.push("ABILITY:" + filterAbility);
	if (filterSetName) filters.push("SETNAME:" + filterSetName);
	if (filterType) filters.push("TYPE:" + filterType);
	if (filterBrigade) filters.push("BRIGADE:" + filterBrigade);
	if (filterRarity) filters.push("RARITY:" + filterRarity);
	if (filterLegality) filters.push("LEGALITY:" + filterLegality);

	var currentFilters = cardFilterTextBox.value.trim();
	var lastSemiColonIndex = currentFilters.lastIndexOf(";");
	if (lastSemiColonIndex !== -1) {
		currentFilters = currentFilters.substring(0, lastSemiColonIndex + 1);
	} else {
		currentFilters = "";
	}

	if (filters.length > 0) {
		cardFilterTextBox.value = currentFilters + filters.join(",");
	} else {
		cardFilterTextBox.value = currentFilters;
	}
	cardFilterChanged();
}

// Function to add additional filters from the filter menu
function addAdditionalFilter() {
	var filterName = document.getElementById("filterName").value.trim();
	var filterIdentifier = document.getElementById("filterIdentifier").value.trim();
	var filterAbility = document.getElementById("filterAbility").value.trim();
	var filterSetName = document.getElementById("filterSetName").value.trim();
	var filterType = document.getElementById("filterType").value.trim();
	var filterBrigade = document.getElementById("filterBrigade").value.trim();
	var filterRarity = document.getElementById("filterRarity").value.trim();
	var filterLegality = document.getElementById("filterLegality").value.trim();

	var filters = [];
	if (filterName) filters.push("NAME:" + filterName);
	if (filterIdentifier) filters.push("IDENTIFIER:" + filterIdentifier);
	if (filterAbility) filters.push("ABILITY:" + filterAbility);
	if (filterSetName) filters.push("SETNAME:" + filterSetName);
	if (filterType) filters.push("TYPE:" + filterType);
	if (filterBrigade) filters.push("BRIGADE:" + filterBrigade);
	if (filterRarity) filters.push("RARITY:" + filterRarity);
	if (filterLegality) filters.push("LEGALITY:" + filterLegality);

	if (filters.length > 0) {
		var currentFilters = cardFilterTextBox.value.trim();
		if (currentFilters) {
			cardFilterTextBox.value = currentFilters + ";" + filters.join(",");
		} else {
			cardFilterTextBox.value = filters.join(",");
		}
		cardFilterChanged();
	}

	// Clear the filter builder fields
	document.getElementById("filterName").value = "";
	document.getElementById("filterIdentifier").value = "";
	document.getElementById("filterAbility").value = "";
	document.getElementById("filterSetName").value = "";
	document.getElementById("filterType").value = "";
	document.getElementById("filterBrigade").value = "";
	document.getElementById("filterRarity").value = "";
	document.getElementById("filterLegality").value = "Rotation";
}

// Function to clear all filters
function clearFilters() {
	document.getElementById("filterName").value = "";
	document.getElementById("filterIdentifier").value = "";
	document.getElementById("filterAbility").value = "";
	document.getElementById("filterSetName").value = "";
	document.getElementById("filterType").value = "";
	document.getElementById("filterBrigade").value = "";
	document.getElementById("filterRarity").value = "";
	document.getElementById("filterLegality").value = "Rotation";
	cardFilterTextBox.value = "";
	cardFilterChanged();
}

// Function to populate dropdowns with options
function populateDropdowns() {
	const sets = [...new Set(cardList.map(card => card.set))].sort();
	const setNames = [...new Set(cardList.map(card => card.officialSet))].sort();
	const types = [...new Set(cardList.map(card => card.type))].sort();
	const brigades = [...new Set(cardList.map(card => card.brigade))].sort();
	const rarities = [...new Set(cardList.map(card => card.rarity))].sort();

	populateDropdown("filterSetName", setNames);
	setSetNames(setNames);
	populateDropdown("filterType", types);
	populateDropdown("filterBrigade", brigades);
	populateDropdown("filterRarity", rarities);
}

function populateDropdown(elementId, options) {
	const dropdown = document.getElementById(elementId);
	// Keep the first "Any" option; drop options from any earlier load
	while (dropdown.options.length > 1) {
		dropdown.remove(1);
	}
	options.forEach(option => {
		const opt = document.createElement("option");
		opt.value = option;
		opt.innerText = option;
		dropdown.appendChild(opt);
	});
}
