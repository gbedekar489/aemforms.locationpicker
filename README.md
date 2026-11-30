# Address Autocomplete and Interactive Map for AEM Forms

Enhance existing Adaptive Forms Text Input Core Components with real-time, country-specific address suggestions and interactive map visualization using a reusable AEM client library. No custom Core Component, HTL override, or Java backend is required for this sample.

## Features

- Address suggestions as users type, powered by Photon.
- Configurable country restriction (United States by default).
- Automatic population of the selected address.
- Interactive Leaflet map with OpenStreetMap tiles and automatic marker updates.
- Adaptive Forms data-model synchronization using GuideBridge.
- Debounced requests and cancellation of outdated searches.

## Prerequisites

- AEM Forms as a Cloud Service with Adaptive Forms Core Components.
- An existing AEM Maven project and access to Cloud Manager.
- Basic familiarity with AEM client libraries and JavaScript.
- Browser access to the external services listed below.

## Repository structure

```text
clientlib-locationpicker/
├── .content.xml
├── js.txt
├── css.txt
├── js/
│   └── locationpicker.js
└── css/
    └── locationpicker.css
```

## Installation

### 1. Copy the client library

Clone or download this repository. Copy the `clientlib-locationpicker` folder into your AEM project's clientlibs directory:

```text
ui.apps/src/main/content/jcr_root/apps/<project>/clientlibs/clientlib-locationpicker/
```

Ensure the folder is covered by your project's content package filter.

### 2. Configure the client library category

The sample uses the category `aemforms.locationpicker`. Verify the following configuration in `clientlib-locationpicker/.content.xml`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<jcr:root
    xmlns:cq="http://www.day.com/jcr/cq/1.0"
    xmlns:jcr="http://www.jcp.org/jcr/1.0"
    jcr:primaryType="cq:ClientLibraryFolder"
    allowProxy="{Boolean}true"
    categories="[aemforms.locationpicker]"/>
```

Include this category in the client libraries loaded by your Adaptive Form. Alternatively, append `aemforms.locationpicker` to the existing `embed` property of your project's base client library, if that library is loaded by the form. Preserve all existing categories in the property.

Prefer form-specific inclusion when possible to avoid enabling address lookup on unrelated pages.

### 3. Configure the Adaptive Form

Create or edit an Adaptive Form based on Core Components. Add a standard Text Input component with these properties:

| Property | Value |
| --- | --- |
| Title | Address |
| Name | `address` |
| Placeholder | Start typing your address |
| Required | As needed |

Place the field at the root of the form for this sample. Its SOM expression is `$form.address`. If the field is nested inside a panel, use its actual SOM expression instead.

### 4. Configure the JavaScript

Open `js/locationpicker.js` and update only the existing configuration object as needed. Retain the rest of the implementation.

```javascript
const config = {
    countryCode: "US",
    minCharacters: 3,
    maxSuggestions: 5,
    debounceDelay: 400,
    mapZoom: 17,
    mapHeight: 300,
    showMap: true,
    selector: 'input[name="address"]',
    somExpression: "$form.address"
};
```

| Property | Description |
| --- | --- |
| `countryCode` | Two-letter ISO country code, such as `US`, `CA`, `GB`, or `IN`. |
| `minCharacters` | Minimum input length before searching. |
| `maxSuggestions` | Maximum number of requested suggestions. |
| `debounceDelay` | Delay in milliseconds before issuing a search. |
| `mapZoom` | Map zoom level after selection. |
| `mapHeight` | Map height in pixels. |
| `showMap` | Enables or disables map visualization. |
| `selector` | CSS selector identifying the rendered input. |
| `somExpression` | Qualified Adaptive Forms field path used by GuideBridge. |

The selector and SOM expression must identify the same field. The sample targets one uniquely identified field; independent model bindings are needed to support multiple fields safely.

### 5. Deploy to AEM as a Cloud Service

Commit the changes to your AEM project's Git repository and push to the branch configured in Cloud Manager. Run a non-production full-stack deployment pipeline targeting your development environment.

After deployment, open the Adaptive Form in Preview mode and refresh the page.

## Test the functionality

1. Enter a sample US address, such as `100 Broadway San Diego`.
2. Wait for address suggestions to appear.
3. Select a suggestion. The complete available address should populate the Text Input and a map should appear below it.
4. Select a different address and verify that the map marker updates.
5. Verify that the selected address is present in the Adaptive Forms runtime model.

Open the browser developer console and execute:

```javascript
guideBridge.resolveNode("$form.address")?.value
```

Compare the model value with the displayed input:

```javascript
console.log({
    htmlValue: document.querySelector('input[name="address"]')?.value,
    modelValue: guideBridge.resolveNode("$form.address")?.value
});
```

Both values should contain the same selected address. Submit the form using sample data and verify the actual submission payload or the configured submit action's output.

The sample stores the formatted address in the Text Input field. Latitude, longitude, and individual address components are not submitted separately unless additional form fields and mappings are implemented.

## How it works

Photon returns matching locations as GeoJSON, including address properties and coordinates. The client library formats the suggestions and updates the selected field using GuideBridge. Leaflet displays the selected coordinates using OpenStreetMap tiles.

Updating the HTML input alone may not synchronize the Adaptive Forms runtime model. The selection handler explicitly updates the field resolved by its SOM expression:

```javascript
const field = window.guideBridge.resolveNode(config.somExpression);
if (field) {
    field.value = address;
}
input.value = address;
```

Photon returns coordinates in `[longitude, latitude]` order; Leaflet expects `[latitude, longitude]`.

## Troubleshooting

| Issue | What to check |
| --- | --- |
| No suggestions appear | Verify that the clientlib is loaded, the selector matches the input, and the complete JavaScript implementation is deployed. |
| No matching US addresses | Check the Photon request and response in the Network tab, including the `countrycode` parameter. |
| Map does not appear | Check Leaflet loading, map tile requests, browser console errors, and Content Security Policy (CSP). |
| Address is incomplete in the form model | Verify the SOM expression and GuideBridge value assignment. |
| Changes are not visible after deployment | Verify the deployed branch, clientlib inclusion, and refresh the browser cache. |

To verify field detection:

```javascript
document.querySelector('input[name="address"]')
```

## External services and production considerations

| Service | Purpose |
| --- | --- |
| [Photon](https://github.com/komoot/photon) | Address search and geocoding |
| [Leaflet](https://leafletjs.com/) | Interactive map rendering |
| [OpenStreetMap](https://www.openstreetmap.org/) | Map data and tiles |

The development sample uses the public Photon endpoint (`photon.komoot.io`), Leaflet 1.9.4 from `unpkg.com`, and OpenStreetMap tiles (`tile.openstreetmap.org`). No API key is required for this setup, but public services are subject to usage policies and do not guarantee production availability.

Before production deployment:

- Review provider usage limits and arrange suitable hosted or self-hosted services.
- Review privacy and security requirements: typed address queries are sent to an external provider, and map requests can reveal the viewed location. Use sample addresses during development.
- Bundle Leaflet locally and configure appropriate CSP directives.
- Retain required map attribution and comply with the [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/).
- Verify keyboard navigation, screen-reader support, error handling, and dynamic form lifecycle behavior.
- Implement separate address validation if required. Country filtering restricts suggestions, not manual entry, and geocoding is not proof of postal deliverability.

## Additional resources

- [AEM Forms documentation](https://experienceleague.adobe.com/en/docs/experience-manager-cloud-service/content/forms/home)
- [Adaptive Forms Core Components source](https://github.com/adobe/aem-core-forms-components)
- [Photon documentation](https://github.com/komoot/photon)
- [Leaflet documentation](https://leafletjs.com/reference.html)

