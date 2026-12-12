<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=messagesPerField.existsError('identifier') || message?has_content; section>
  <#if section = "header">
    ${msg("makannaOtpTitle")}
  <#elseif section = "form">
    <form id="kc-otp-identify" class="pf-v5-c-form" action="${url.loginAction}" method="post" novalidate>
      <input type="hidden" name="step" value="identify">
      <div class="${properties.kcFormGroupClass}">
        <label for="identifier" class="${properties.kcLabelClass}">${msg("makannaOtpIdentifierLabel")}</label>
        <p class="mk-hint" id="identifier-hint">${msg("makannaOtpIdentifierHint")}</p>
        <span class="${properties.kcInputClass}">
          <input id="identifier" name="identifier" type="text" class="mk-ltr" dir="ltr" inputmode="email"
                 autocomplete="username" autofocus aria-describedby="identifier-hint" required>
        </span>
      </div>
      <div class="${properties.kcFormActionGroupClass}">
        <button id="kc-otp-send" class="pf-v5-c-button pf-m-primary pf-m-block" type="submit">${msg("makannaOtpSend")}</button>
      </div>
    </form>
  </#if>
</@layout.registrationLayout>
