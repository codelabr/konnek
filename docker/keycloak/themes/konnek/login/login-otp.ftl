<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('totp'); section>
    <#if section = "form">
        <div class="konnek-card-header">
            <div class="konnek-card-title">${msg("otpTitle","Two-factor authentication")}</div>
            <div class="konnek-card-subtitle">${msg("otpSubtitle","Enter the code from your authenticator app")}</div>
        </div>

        <form id="kc-otp-login-form" action="${url.loginAction}" method="post">
            <div class="konnek-form-group">
                <label for="otp" class="konnek-label">${msg("loginOtpOneTime","Verification code")}</label>
                <input id="otp" name="otp" type="text"
                       class="konnek-otp-input<#if messagesPerField.existsError('totp')> is-invalid</#if>"
                       autocomplete="one-time-code"
                       inputmode="numeric"
                       autofocus
                       placeholder="000000">
                <#if messagesPerField.existsError('totp')>
                    <div class="konnek-field-error">${kcSanitize(messagesPerField.getFirstError('totp'))?no_esc}</div>
                </#if>
            </div>

            <button type="submit" class="konnek-btn-primary">${msg("doLogIn","Verify")}</button>
        </form>
    </#if>
</@layout.registrationLayout>
