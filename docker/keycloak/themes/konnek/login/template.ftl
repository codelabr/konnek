<#macro localeToggle>
<#if realm.internationalizationEnabled && locale.supported?size gt 1>
    <nav class="kn-locale" aria-label="Language">
        <#-- Keycloak sorts locale.supported by the label in the current language, so the order would change on every
             switch: list them in the theme's own order (theme.properties `locales`), any others after -->
        <#assign order = (properties.locales!"")?split(",")>
        <#assign ordered = order?map(tag -> locale.supported?filter(l -> l.languageTag == tag))?filter(m -> m?has_content)?map(m -> m[0])>
        <#list ordered + locale.supported?filter(l -> !order?seq_contains(l.languageTag)) as l>
            <a href="${l.url}" lang="${l.languageTag}" class="kn-locale-item<#if l.languageTag == locale.currentLanguageTag> is-current</#if>"
               <#if l.languageTag == locale.currentLanguageTag>aria-current="true"</#if>>${l.languageTag?upper_case}</a>
        </#list>
    </nav>
</#if>
</#macro>
<#macro registrationLayout bodyClass="" displayInfo=false displayMessage=true displayRequiredFields=false displayWide=false showAnotherWayIfPresent=true>
<!DOCTYPE html>
<html lang="${(locale.currentLanguageTag)!'en'}">
<head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
    <meta name="robots" content="noindex, nofollow">
    <meta name="viewport" content="width=device-width, initial-scale=1">

    <title>${msg("loginTitle",(realm.displayName!''))}</title>
    <link rel="icon" href="${url.resourcesPath}/img/logo.png?v=${properties.assetVersion!}" type="image/png" />

    <#if properties.styles?has_content>
        <#list properties.styles?split(' ') as style>
            <link href="${url.resourcesPath}/${style}?v=${properties.assetVersion!}" rel="stylesheet" />
        </#list>
    </#if>
    <#if properties.scripts?has_content>
        <#list properties.scripts?split(' ') as script>
            <script src="${url.resourcesPath}/${script}?v=${properties.assetVersion!}" type="text/javascript" defer></script>
        </#list>
    </#if>
    <#if scripts??>
        <#list scripts as script>
            <script src="${script}" type="text/javascript"></script>
        </#list>
    </#if>
</head>
<body class="kn-body" data-show-password="${msg("showPassword")}" data-hide-password="${msg("hidePassword")}">
<div class="kn-page">
    <#-- Echo of the panel's subject in the empty bottom-right corner (wide screens only) -->
    <svg class="kn-echo" viewBox="0 0 560 420" preserveAspectRatio="xMaxYMax slice" aria-hidden="true" fill="none">
        <g transform="translate(600 470) rotate(-12)">
            <g opacity="0.08" stroke="var(--kn-brand)" stroke-width="2" stroke-linecap="round">
                <path d="M-150 0 L-10 -120 M-150 0 L20 130"/>
                <circle cx="-150" cy="0" r="30"/><circle cx="-10" cy="-120" r="22"/><circle cx="20" cy="130" r="22"/>
            </g>
            <g opacity="0.045" stroke="var(--kn-brand)" stroke-width="1.6" stroke-linecap="round">
                <path d="M-260 0 L-20 -210 M-260 0 L40 230"/>
                <circle cx="-260" cy="0" r="50"/><circle cx="-20" cy="-210" r="38"/><circle cx="40" cy="230" r="38"/>
            </g>
        </g>
    </svg>

    <#-- The product's half: a panel beside the form on a wide screen, a band above it on a narrow one -->
    <section class="kn-panel">
        <svg class="kn-artwork" viewBox="0 0 520 780" preserveAspectRatio="xMidYMid slice" aria-hidden="true" fill="none">
            <defs>
                <radialGradient id="kn-high" cx="0.16" cy="0.1" r="0.95">
                    <stop offset="0" stop-color="var(--kn-brand-soft)" stop-opacity="0.42"/>
                    <stop offset="0.55" stop-color="var(--kn-brand-soft)" stop-opacity="0.08"/>
                    <stop offset="1" stop-color="var(--kn-brand-soft)" stop-opacity="0"/>
                </radialGradient>
                <radialGradient id="kn-low" cx="0.95" cy="0.92" r="0.8">
                    <stop offset="0" stop-color="var(--kn-brand-pale)" stop-opacity="0.18"/>
                    <stop offset="1" stop-color="var(--kn-brand-pale)" stop-opacity="0"/>
                </radialGradient>
                <radialGradient id="kn-edge" cx="0.4" cy="0.42" r="0.78">
                    <stop offset="0.45" stop-color="#000" stop-opacity="0"/>
                    <stop offset="1" stop-color="#000" stop-opacity="0.24"/>
                </radialGradient>
                <linearGradient id="kn-stroke" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stop-color="var(--kn-brand-pale)" stop-opacity="0.95"/>
                    <stop offset="0.5" stop-color="var(--kn-brand-soft)" stop-opacity="0.55"/>
                    <stop offset="1" stop-color="var(--kn-brand-soft)" stop-opacity="0.1"/>
                </linearGradient>
                <#-- The Konnek mark's network: a hub joined to two nodes, two free nodes beside it -->
                <g id="kn-net">
                    <path d="M-1.6 0 L1.8 -2.9 M-1.6 0 L2.4 3.2" stroke="url(#kn-stroke)" stroke-linecap="round"/>
                    <circle cx="-1.6" cy="0" r="0.62" stroke="url(#kn-stroke)"/>
                    <circle cx="1.8" cy="-2.9" r="0.5" stroke="url(#kn-stroke)"/>
                    <circle cx="2.4" cy="3.2" r="0.5" stroke="url(#kn-stroke)"/>
                    <circle cx="-1.6" cy="-2.9" r="0.5" stroke="url(#kn-stroke)"/>
                    <circle cx="-1.6" cy="3.2" r="0.5" stroke="url(#kn-stroke)"/>
                </g>
            </defs>
            <rect width="520" height="780" fill="url(#kn-high)"/>
            <rect width="520" height="780" fill="url(#kn-low)"/>
            <g transform="translate(250 480) rotate(-10)">
                <use href="#kn-net" transform="scale(34)" stroke-width="0.075" opacity="0.55"/>
                <use href="#kn-net" transform="scale(52)" stroke-width="0.04" opacity="0.26"/>
                <use href="#kn-net" transform="scale(74)" stroke-width="0.024" opacity="0.14"/>
                <use href="#kn-net" transform="scale(100)" stroke-width="0.015" opacity="0.07"/>
            </g>
            <g fill="var(--kn-brand-pale)">
                <circle cx="118" cy="392" r="2.2" fill-opacity="0.38"/>
                <circle cx="372" cy="560" r="2.6" fill-opacity="0.3"/>
                <circle cx="420" cy="312" r="1.8" fill-opacity="0.26"/>
                <circle cx="64" cy="610" r="1.6" fill-opacity="0.22"/>
                <circle cx="300" cy="196" r="2" fill-opacity="0.18"/>
            </g>
            <rect width="520" height="780" fill="url(#kn-edge)"/>
        </svg>

        <span class="kn-panel-locale"><@localeToggle/></span>

        <div class="kn-brand">
            <span class="kn-brand-tile"><img src="${url.resourcesPath}/img/logo.png?v=${properties.assetVersion!}" alt="" /></span>
            <span class="kn-brand-text">
                <span class="kn-brand-name">Konnek</span>
                <span class="kn-brand-tagline-small">${msg("brandTagline")}</span>
            </span>
        </div>

        <div class="kn-strapline">
            <span class="kn-hairline kn-hairline-light"></span>
            <p>${msg("brandTagline")}</p>
        </div>
    </section>

    <#-- The form's half, and nothing else in it -->
    <div class="kn-column">
        <header class="kn-column-head"><@localeToggle/></header>

        <main class="kn-main">
            <div class="kn-card">
                <span class="kn-hairline"></span>
                <#if displayMessage && message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
                    <div class="kn-alert kn-alert-${message.type}" role="alert">
                        ${kcSanitize(message.summary)?no_esc}
                    </div>
                </#if>
                <#nested "form">


                <#if displayInfo>
                    <div class="kn-info"><#nested "info"></div>
                </#if>
            </div>
        </main>

        <footer class="kn-column-foot">
            <span class="kn-chip">&copy; ${.now?string('yyyy')} Konnek</span>
        </footer>
    </div>
</div>
</body>
</html>
</#macro>
