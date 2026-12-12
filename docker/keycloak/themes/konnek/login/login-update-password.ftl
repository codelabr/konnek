<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('password','password-confirm'); section>
    <#if section = "form">
        <div class="konnek-card-header">
            <div class="konnek-card-title">${msg("updatePasswordTitle","Change password")}</div>
            <div class="konnek-card-subtitle">${msg("updatePasswordSubtitle","Choose a new password for your Konnek account")}</div>
        </div>

        <form id="kc-passwd-update-form" action="${url.loginAction}" method="post">
            <#-- Lets password managers store the new password under the right account -->
            <input type="text" id="username" name="username" value="${(username!'')}" autocomplete="username" readonly hidden />

            <div class="konnek-form-group">
                <label for="password-new" class="konnek-label">${msg("passwordNew")}</label>
                <input id="password-new" name="password-new" type="password" autofocus
                       class="konnek-input<#if messagesPerField.existsError('password','password-confirm')> is-invalid</#if>"
                       autocomplete="new-password" />
                <#if messagesPerField.existsError('password')>
                    <div class="konnek-field-error">${kcSanitize(messagesPerField.get('password'))?no_esc}</div>
                </#if>
            </div>

            <div class="konnek-form-group">
                <label for="password-confirm" class="konnek-label">${msg("passwordConfirm")}</label>
                <input id="password-confirm" name="password-confirm" type="password"
                       class="konnek-input<#if messagesPerField.existsError('password-confirm')> is-invalid</#if>"
                       autocomplete="new-password" />
                <#if messagesPerField.existsError('password-confirm')>
                    <div class="konnek-field-error">${kcSanitize(messagesPerField.get('password-confirm'))?no_esc}</div>
                </#if>
            </div>

            <div class="konnek-checkbox-group">
                <input id="logout-sessions" name="logout-sessions" type="checkbox" value="on" checked />
                <label for="logout-sessions">${msg("logoutOtherSessions")}</label>
            </div>

            <div class="konnek-form-group">
                <button type="submit" class="konnek-btn-primary" id="kc-submit">${msg("updatePasswordSubmit","Change password")}</button>
            </div>

            <#if isAppInitiatedAction??>
                <div class="konnek-forgot-link">
                    <button type="submit" class="konnek-link konnek-link-button" name="cancel-aia" value="true" formnovalidate>${msg("updatePasswordCancel","Cancel")}</button>
                </div>
            </#if>
        </form>
    </#if>
</@layout.registrationLayout>
