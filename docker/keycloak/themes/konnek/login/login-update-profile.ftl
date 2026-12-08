<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=!messagesPerField.existsError('firstName','lastName','email'); section>
    <#if section = "form">
        <div class="konnek-card-header">
            <div class="konnek-card-title">${msg("updateProfileTitle","Update profile")}</div>
            <div class="konnek-card-subtitle">${msg("updateProfileSubtitle","Please complete your profile information")}</div>
        </div>

        <form id="kc-update-profile-form" action="${url.loginAction}" method="post">
            <div class="konnek-name-row">
                <div class="konnek-form-group">
                    <label for="firstName" class="konnek-label">${msg("firstName")}</label>
                    <input id="firstName" name="firstName" type="text"
                           class="konnek-input<#if messagesPerField.existsError('firstName')> is-invalid</#if>"
                           value="${(user.firstName!'')}"
                           placeholder="${msg("firstNamePlaceholder","First name")}">
                    <#if messagesPerField.existsError('firstName')>
                        <div class="konnek-field-error">${kcSanitize(messagesPerField.getFirstError('firstName'))?no_esc}</div>
                    </#if>
                </div>
                <div class="konnek-form-group">
                    <label for="lastName" class="konnek-label">${msg("lastName")}</label>
                    <input id="lastName" name="lastName" type="text"
                           class="konnek-input<#if messagesPerField.existsError('lastName')> is-invalid</#if>"
                           value="${(user.lastName!'')}"
                           placeholder="${msg("lastNamePlaceholder","Last name")}">
                    <#if messagesPerField.existsError('lastName')>
                        <div class="konnek-field-error">${kcSanitize(messagesPerField.getFirstError('lastName'))?no_esc}</div>
                    </#if>
                </div>
            </div>

            <div class="konnek-form-group">
                <label for="email" class="konnek-label">${msg("email")}</label>
                <input id="email" name="email" type="email"
                       class="konnek-input<#if messagesPerField.existsError('email')> is-invalid</#if>"
                       value="${(user.email!'')}"
                       placeholder="${msg("emailPlaceholder","your@email.com")}">
                <#if messagesPerField.existsError('email')>
                    <div class="konnek-field-error">${kcSanitize(messagesPerField.getFirstError('email'))?no_esc}</div>
                </#if>
            </div>

            <button type="submit" class="konnek-btn-primary">${msg("doSubmit","Save changes")}</button>
        </form>
    </#if>
</@layout.registrationLayout>
