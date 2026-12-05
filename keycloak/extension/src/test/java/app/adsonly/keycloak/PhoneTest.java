package app.adsonly.keycloak;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class PhoneTest {
    @Test void numbersAreUnderstoodHoweverTheyAreTyped() {
        assertEquals("+919876543210", Phone.parse("+91 98765 43210").orElseThrow().full());
        assertEquals("+919876543210", Phone.parse("9876543210").orElseThrow().full());
        assertEquals("+919876543210", Phone.parse("919876543210").orElseThrow().full());
        assertEquals("+14155552671", Phone.parse("+1 415 555 2671").orElseThrow().full());
        assertTrue(Phone.parse("12345").isEmpty());
        assertTrue(Phone.parse(null).isEmpty());
        assertTrue(Phone.parse("call me").isEmpty());
    }

    @Test void theNumberIsShownGrouped() {
        assertEquals("+91 98765 43210", Phone.parse("9876543210").orElseThrow().shown());
    }

    @Test void developmentCodeIsZeros() {
        var dev = new Otp.Development();
        var phone = Phone.parse("9876543210").orElseThrow();
        var sent = dev.send(phone);
        assertTrue(sent.ok());
        assertTrue(dev.check(phone, sent.id(), "0000"));
        assertFalse(dev.check(phone, sent.id(), "1111"));
        assertFalse(dev.check(phone, "other", "0000"));
    }

    @Test void productionWithoutAnSmsAccountSendsNothing() {
        var off = new Otp.Unavailable();
        assertFalse(off.send(Phone.parse("9876543210").orElseThrow()).ok());
    }
}
