<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('firstName','lastName','email','username','password','password-confirm'); section>
    <#if section = "form">
        <div class="konnek-card-header">
            <div class="konnek-card-title">${msg("registerTitle1","Create account")}</div>
            <div class="konnek-card-subtitle">${msg("registerSubtitle","Join Konnek today")}</div>
        </div>

        <form id="kc-register-form" action="${url.registrationAction}" method="post">
            <div class="konnek-name-row">
                <div class="konnek-form-group">
                    <label for="firstName" class="konnek-label">${msg("firstName")}</label>
                    <input id="firstName" name="firstName" type="text"
                           class="konnek-input<#if messagesPerField.existsError('firstName')> is-invalid</#if>"
                           value="${(register.formData.firstName!'')}" />
                </div>
                <div class="konnek-form-group">
                    <label for="lastName" class="konnek-label">${msg("lastName")}</label>
                    <input id="lastName" name="lastName" type="text"
                           class="konnek-input<#if messagesPerField.existsError('lastName')> is-invalid</#if>"
                           value="${(register.formData.lastName!'')}" />
                </div>
            </div>

            <#if !realm.registrationEmailAsUsername>
                <div class="konnek-form-group">
                    <label for="username" class="konnek-label">${msg("username")}</label>
                    <input id="username" name="username" type="text"
                           class="konnek-input<#if messagesPerField.existsError('username')> is-invalid</#if>"
                           value="${(register.formData.username!'')}"
                           autocomplete="username" />
                </div>
            </#if>

            <div class="konnek-form-group">
                <label for="email" class="konnek-label">${msg("email")}</label>
                <input id="email" name="email" type="email"
                       class="konnek-input<#if messagesPerField.existsError('email')> is-invalid</#if>"
                       value="${(register.formData.email!'')}"
                       autocomplete="email" />
            </div>

            <#if passwordRequired??>
                <div class="konnek-form-group">
                    <label for="password" class="konnek-label">${msg("password")}</label>
                    <input id="password" name="password" type="password"
                           class="konnek-input<#if messagesPerField.existsError('password')> is-invalid</#if>"
                           autocomplete="new-password" />
                </div>

                <div class="konnek-form-group">
                    <label for="password-confirm" class="konnek-label">${msg("passwordConfirm")}</label>
                    <input id="password-confirm" name="password-confirm" type="password"
                           class="konnek-input<#if messagesPerField.existsError('password-confirm')> is-invalid</#if>"
                           autocomplete="new-password" />
                </div>
            </#if>

            <#if recaptchaRequired??>
                <div class="konnek-form-group">
                    <div class="g-recaptcha" data-size="compact" data-sitekey="${recaptchaSiteKey}"></div>
                </div>
            </#if>

            <div class="konnek-form-group">
                <button type="submit" class="konnek-btn-primary">${msg("doRegister")}</button>
            </div>

            <div class="konnek-footer">
                ${msg("alreadyHaveAccount","Already have an account?")} <a href="${url.loginUrl}" class="konnek-link">${msg("doLogIn")}</a>
            </div>
        </form>
    </#if>
</@layout.registrationLayout>
