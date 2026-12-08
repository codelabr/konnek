<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=false; section>
    <#if section = "form">
        <div class="konnek-error-icon">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/>
                <line x1="12" y1="9" x2="12" y2="13"/>
                <line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
        </div>

        <div class="konnek-error-title">
            ${msg("errorTitle","Something went wrong")}
        </div>

        <#if message?has_content>
            <div class="konnek-error-message">
                ${kcSanitize(message.summary)?no_esc}
            </div>
        </#if>

        <#if client?? && client.baseUrl?has_content>
            <a href="${client.baseUrl}" class="konnek-btn-secondary" style="text-align: center; line-height: 48px;">
                ${msg("backToApplication","Back to application")}
            </a>
        <#else>
            <a href="${url.loginUrl}" class="konnek-btn-secondary" style="text-align: center; line-height: 48px;">
                ${msg("backToLogin")}
            </a>
        </#if>
    </#if>
</@layout.registrationLayout>
