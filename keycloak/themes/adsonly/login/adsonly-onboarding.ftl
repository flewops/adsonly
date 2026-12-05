<#import "template.ftl" as layout>
<@layout.registrationLayout displayMessage=true; section>
  <#if section = "header">
    ${msg("onboardingTitle")}
  <#elseif section = "form">
    <#assign picked = (answers.side)!''>
    <p class="instruction">${msg("onboardingLead")}</p>
    <form id="kc-onboarding-form" action="${url.loginAction}" method="post">
      <div class="ob-choices" role="radiogroup" aria-label="${msg('onboardingTitle')}">
        <label class="ob-choice <#if picked == 'advertiser'>is-on</#if>">
          <input type="radio" name="side" value="advertiser" <#if picked == 'advertiser'>checked</#if> required />
          <span class="ob-text"><b>${msg("onboardingAdvertiser")}</b><small>${msg("onboardingAdvertiserBody")}</small></span>
        </label>
        <label class="ob-choice <#if picked == 'owner'>is-on</#if>">
          <input type="radio" name="side" value="owner" <#if picked == 'owner'>checked</#if> required />
          <span class="ob-text"><b>${msg("onboardingOwner")}</b><small>${msg("onboardingOwnerBody")}</small></span>
        </label>
      </div>

      <div class="form-group">
        <label for="full_name">${msg("onboardingName")}</label>
        <input type="text" id="full_name" name="full_name" class="pf-c-form-control" autocomplete="name" maxlength="120" required
               value="${(answers.full_name)!''}" aria-invalid="<#if messagesPerField.existsError('full_name')>true<#else>false</#if>" />
        <#if messagesPerField.existsError('full_name')><span class="kc-feedback-text" aria-live="polite">${kcSanitize(messagesPerField.get('full_name'))?no_esc}</span></#if>
      </div>

      <div class="form-group" id="ob-company">
        <label for="company_name"><span class="ob-co-owner">${msg("onboardingCompanyOwner")}</span><span class="ob-co-advertiser">${msg("onboardingCompanyAdvertiser")}</span></label>
        <input type="text" id="company_name" name="company_name" class="pf-c-form-control" autocomplete="organization" maxlength="160"
               value="${(answers.company_name)!''}" aria-invalid="<#if messagesPerField.existsError('company_name')>true<#else>false</#if>" />
        <p class="kc-step-note ob-co-owner">${msg("onboardingCompanyHint")}</p>
        <#if messagesPerField.existsError('company_name')><span class="kc-feedback-text" aria-live="polite">${kcSanitize(messagesPerField.get('company_name'))?no_esc}</span></#if>
      </div>

      <p class="kc-step-note">${msg("onboardingFinal")}</p>
      <div id="kc-form-buttons">
        <button class="pf-c-button pf-m-primary" type="submit">${msg("doContinue")}</button>
      </div>
    </form>
    <script>
      // Only the label and the "required" flag change with the choice; the choice itself is what the server uses.
      (function () {
        var form = document.getElementById('kc-onboarding-form');
        var company = document.getElementById('company_name');
        function sync() {
          var v = (form.querySelector('input[name=side]:checked') || {}).value || '';
          form.setAttribute('data-side', v);
          company.required = v === 'owner';
          Array.prototype.forEach.call(form.querySelectorAll('.ob-choice'), function (l) { l.classList.toggle('is-on', l.querySelector('input').checked); });
        }
        form.addEventListener('change', sync);
        sync();
      })();
    </script>
  </#if>
</@layout.registrationLayout>
