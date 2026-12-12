<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('username','password'); section>
    <#if section = "form">
        <div class="konnek-card-header">
            <div class="konnek-card-title">${msg("loginTitle1","Sign in")}</div>
            <div class="konnek-card-subtitle">${msg("loginSubtitle","Welcome back to Konnek")}</div>
        </div>

        <form id="kc-form-login" action="${url.loginAction}" method="post">
            <#-- Re-authentication (e.g. before changing the password): Keycloak already knows the user -->
            <#if usernameHidden??>
                <div class="konnek-form-group konnek-attempted-user">
                    <span class="konnek-attempted-username">${auth.attemptedUsername}</span>
                    <a href="${url.loginRestartFlowUrl}" class="konnek-link">${msg("reauthOtherAccount","Use another account")}</a>
                </div>
            <#else>
                <div class="konnek-form-group">
                    <label for="username" class="konnek-label">
                        <#if !realm.loginWithEmailAllowed>${msg("username")}<#elseif !realm.registrationEmailAsUsername>${msg("usernameOrEmail")}<#else>${msg("email")}</#if>
                    </label>
                    <input id="username" name="username" type="text"
                           class="konnek-input<#if messagesPerField.existsError('username','password')> is-invalid</#if>"
                           value="${(login.username!'')}"
                           autocomplete="username"
                           autofocus />
                </div>
            </#if>

            <div class="konnek-form-group">
                <label for="password" class="konnek-label">${msg("password")}</label>
                <input id="password" name="password" type="password"
                       class="konnek-input<#if messagesPerField.existsError('username','password')> is-invalid</#if>"
                       autocomplete="current-password" <#if usernameHidden??>autofocus</#if> />
            </div>

            <#if realm.rememberMe && !usernameHidden??>
                <div class="konnek-checkbox-group">
                    <input id="rememberMe" name="rememberMe" type="checkbox"
                           <#if login.rememberMe??>checked</#if> />
                    <label for="rememberMe">${msg("rememberMe")}</label>
                </div>
            </#if>

            <input type="hidden" id="id-hidden-input" name="credentialId"
                   <#if auth.selectedCredential?has_content>value="${auth.selectedCredential}"</#if> />

            <div class="konnek-form-group">
                <button type="submit" class="konnek-btn-primary" name="login" id="kc-login">${msg("doLogIn")}</button>
            </div>

            <#if realm.resetPasswordAllowed>
                <div class="konnek-forgot-link">
                    <a href="${url.loginResetCredentialsUrl}" class="konnek-link">${msg("doForgotPassword")}</a>
                </div>
            </#if>
        </form>

        <#if realm.registrationAllowed && !registrationDisabled?? && !usernameHidden??>
            <div class="konnek-footer">
                ${msg("noAccount","Don't have an account?")} <a href="${url.registrationUrl}" class="konnek-link">${msg("doRegister")}</a>
            </div>
        </#if>
    </#if>
</@layout.registrationLayout>
