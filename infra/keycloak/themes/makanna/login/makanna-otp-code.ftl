<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=true; section>
  <#if section = "header">
    ${msg("makannaOtpCodeTitle")}
  <#elseif section = "form">
    <p class="mk-hint">${msg("makannaOtpCodeTarget")} <bdi class="mk-ltr" dir="ltr">${otpTarget!""}</bdi></p>
    <form id="kc-otp-code" class="pf-v5-c-form" action="${url.loginAction}" method="post" novalidate>
      <input type="hidden" name="step" value="verify">
      <div class="${properties.kcFormGroupClass}">
        <label for="code" class="${properties.kcLabelClass}">${msg("makannaOtpCodeLabel")}</label>
        <p class="mk-hint" id="code-hint">${msg("makannaOtpCodeHint")}</p>
        <span class="${properties.kcInputClass}">
          <input id="code" name="code" type="text" class="mk-ltr" dir="ltr" inputmode="numeric" pattern="[0-9]*"
                 maxlength="6" autocomplete="one-time-code" autofocus aria-describedby="code-hint" required>
        </span>
      </div>
      <div class="${properties.kcFormActionGroupClass}">
        <button id="kc-otp-verify" class="pf-v5-c-button pf-m-primary pf-m-block" type="submit">${msg("makannaOtpVerify")}</button>
      </div>
    </form>
    <div class="mk-actions">
      <form action="${url.loginAction}" method="post">
        <input type="hidden" name="step" value="resend">
        <button id="kc-otp-resend" class="pf-v5-c-button pf-m-link" type="submit">${msg("makannaOtpResend")}</button>
      </form>
      <#if (otpChannel!"SMS") == "SMS">
      <form action="${url.loginAction}" method="post">
        <input type="hidden" name="step" value="email">
        <button id="kc-otp-email" class="pf-v5-c-button pf-m-link" type="submit">${msg("makannaOtpUseEmail")}</button>
      </form>
      </#if>
      <a id="kc-otp-restart" class="pf-v5-c-button pf-m-link" href="${url.loginRestartFlowUrl}">${msg("makannaOtpChange")}</a>
    </div>
  </#if>
</@layout.registrationLayout>
