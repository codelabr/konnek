<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('username'); section>
    <#if section = "form">
        <div class="konnek-card-header">
            <div class="konnek-card-title">${msg("resetPasswordTitle","Reset password")}</div>
            <div class="konnek-card-subtitle">${msg("resetPasswordSubtitle","Enter your username or email to receive a reset link")}</div>
        </div>

        <form id="kc-reset-password-form" action="${url.loginAction}" method="post">
            <div class="konnek-form-group">
                <label for="username" class="konnek-label">
                    <#if !realm.loginWithEmailAllowed>${msg("username")}<#elseif !realm.registrationEmailAsUsername>${msg("usernameOrEmail")}<#else>${msg("email")}</#if>
                </label>
                <input id="username" name="username" type="text"
                       class="konnek-input<#if messagesPerField.existsError('username')> is-invalid</#if>"
                       autofocus
                       value="${(auth.attemptedUsername!'')}"
                       placeholder="${msg("resetPlaceholder","Enter your username or email")}">
                <#if messagesPerField.existsError('username')>
                    <div class="konnek-field-error">${kcSanitize(messagesPerField.getFirstError('username'))?no_esc}</div>
                </#if>
            </div>

            <button type="submit" class="konnek-btn-primary">${msg("doSubmit","Send reset link")}</button>

            <div class="konnek-footer">
                <a href="${url.loginUrl}" class="konnek-link">&larr; ${msg("backToLogin")}</a>
            </div>
        </form>
    </#if>
</@layout.registrationLayout>
