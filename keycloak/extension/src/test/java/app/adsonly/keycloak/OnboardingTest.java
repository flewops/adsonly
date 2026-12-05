package app.adsonly.keycloak;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class OnboardingTest {
    @Test void advertiserNeedsOnlyAName() {
        var a = Onboarding.check("advertiser", "  Asha   Rao ", "").answers().orElseThrow();
        assertEquals("advertiser", a.side());
        assertEquals("Asha", a.firstName());
        assertEquals("Rao", a.lastName());
        assertEquals("", a.company());
    }

    @Test void ownerNeedsACompany() {
        var p = Onboarding.check("owner", "Ravi Kumar", "   ").problem().orElseThrow();
        assertEquals("company_name", p.field());
        var a = Onboarding.check("owner", "Ravi Kumar", " Chennai  Signage Co ").answers().orElseThrow();
        assertEquals("Chennai Signage Co", a.company());
    }

    @Test void onlyTheTwoSidesAreAccepted() {
        assertEquals("side", Onboarding.check("admin", "Ravi Kumar", "x").problem().orElseThrow().field());
        assertEquals("side", Onboarding.check(null, "Ravi Kumar", "x").problem().orElseThrow().field());
    }

    @Test void aSingleWordNameIsKeptAsTheFirstName() {
        var a = Onboarding.check("advertiser", "Madonna", "").answers().orElseThrow();
        assertEquals("Madonna", a.firstName());
        assertEquals("", a.lastName());
        assertTrue(Onboarding.check("advertiser", "A", "").problem().isPresent());
    }
}
