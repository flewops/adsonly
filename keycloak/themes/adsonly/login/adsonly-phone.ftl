<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=true; section>
  <#if section = "header">
    ${msg("phoneTitle")}
  <#elseif section = "form">
    <#if step == "code">
      <p class="instruction">${msg("phoneCodeLead", shownNumber)}</p>
      <#if devCode?has_content><p class="kc-step-note">${msg("phoneDevHint", devCode)}</p></#if>
      <form id="kc-phone-form" action="${url.loginAction}" method="post">
        <input type="hidden" name="step" value="verify" />
        <div class="form-group">
          <label for="code">${msg("phoneCode")}</label>
          <input type="text" id="code" name="code" class="pf-c-form-control" inputmode="numeric" autocomplete="one-time-code" maxlength="8" required autofocus
                 aria-invalid="<#if messagesPerField.existsError('code')>true<#else>false</#if>" />
          <#if messagesPerField.existsError('code')><span class="kc-feedback-text" aria-live="polite">${kcSanitize(messagesPerField.get('code'))?no_esc}</span></#if>
        </div>
        <div id="kc-form-buttons">
          <button class="pf-c-button pf-m-primary" type="submit">${msg("phoneConfirm")}</button>
        </div>
      </form>
      <form action="${url.loginAction}" method="post" class="ph-again">
        <input type="hidden" name="step" value="change" />
        <button class="pf-c-button pf-m-secondary" type="submit">${msg("phoneChange")}</button>
      </form>
    <#else>
      <p class="instruction">${msg("phoneLead")}</p>
      <form id="kc-phone-form" action="${url.loginAction}" method="post">
        <input type="hidden" name="step" value="send" />
        <div class="form-group">
          <label for="phone">${msg("phoneNumber")}</label>
          <input type="tel" id="phone" name="phone" class="pf-c-form-control" inputmode="tel" autocomplete="tel" placeholder="98765 43210" maxlength="20" required autofocus
                 value="${typed!''}" aria-invalid="<#if messagesPerField.existsError('phone')>true<#else>false</#if>" />
          <#if messagesPerField.existsError('phone')><span class="kc-feedback-text" aria-live="polite">${kcSanitize(messagesPerField.get('phone'))?no_esc}</span></#if>
        </div>
        <div id="kc-form-buttons">
          <button class="pf-c-button pf-m-primary" type="submit">${msg("phoneSend")}</button>
        </div>
      </form>
    </#if>
  </#if>
</@layout.registrationLayout>
