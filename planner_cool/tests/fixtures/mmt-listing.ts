/**
 * Hand-written MakeMyTrip-style listing fixture for the card parser tests.
 * It deliberately resembles the owner's Python script selectors and is NOT
 * fetched from MakeMyTrip during tests.
 */
export const MMT_LISTING_FIXTURE = `
<div class="listingContainer">
  <div class="listingRowOuter" data-testid="hotel-card">
    <a class="hotelLink" href="/hotels/hotel-details/?hotelId=201801231234567&city=CTGOI&locusId=CTGOI">
      <div class="listingRowContent">
        <p id="hlistpg_hotel_name">Taj Exotica Resort &amp; Spa, Goa</p>
        <p id="hlistpg_hotel_location">Benaulim, South Goa</p>
        <span data-stars="5">5 star hotel</span>
        <span id="hlistpg_hotel_user_rating">8.7/10</span>
        <p class="reviewCount">1,284 reviews</p>
        <div class="priceSection">
          <span id="hlistpg_hotel_shown_price">₹ 12,400</span>
          <div class="taxesAndFees">+ ₹ 1,525 taxes &amp; fees</div>
        </div>
        <ul>
          <li class="amenity">Free breakfast</li>
          <li class="amenity">Pool</li>
          <li class="amenity">Spa</li>
          <li class="amenity">Wi-Fi</li>
          <li class="amenity">Airport shuttle</li>
        </ul>
      </div>
    </a>
  </div>

  <div class="listingRowOuter" data-testid="hotel-card">
    <a class="hotelLink" href="https://www.makemytrip.com/hotels/zytel-goa-details-goa.html">
      <p id="hlistpg_hotel_name">Zostel Goa (Anjuna)</p>
      <p id="hlistpg_hotel_location">Anjuna, North Goa</p>
      <span data-stars="2">2 star hotel</span>
      <span id="hlistpg_hotel_user_rating">7.9/10</span>
      <span class="blueText">Free Wi-Fi</span>
      <span class="blueText">Café</span>
      <span id="hlistpg_hotel_shown_price">₹2,150</span>
    </a>
  </div>

  <div class="listingRowOuter">
    <a class="hotelLink" href="javascript:alert(1)">
      <p id="hlistpg_hotel_name">Bad Link Hotel</p>
    </a>
  </div>

  <div class="listingRowOuter">
    <p>No name here, so this card must be ignored.</p>
  </div>
</div>
`;

/** A card whose only content belongs to a different town than Goa. */
export const MMT_WRONG_CITY_FIXTURE = `
<div class="listingContainer">
  <div class="listingRowOuter">
    <a class="hotelLink" href="https://www.makemytrip.com/hotels/hotel-details/?hotelId=ABC12345">
      <p id="hlistpg_hotel_name">The Oberoi Mumbai</p>
      <p id="hlistpg_hotel_location">Nariman Point, Mumbai</p>
      <span id="hlistpg_hotel_shown_price">₹ 18,000</span>
    </a>
  </div>
  <div class="listingRowOuter">
    <a class="hotelLink" href="https://www.makemytrip.com/hotels/hotel-details/?hotelId=DEF67890">
      <p id="hlistpg_hotel_name">Taj Mahal Palace Mumbai</p>
      <p id="hlistpg_hotel_location">Colaba, Mumbai</p>
      <span id="hlistpg_hotel_shown_price">₹ 22,000</span>
    </a>
  </div>
</div>
`;

export const MMT_CAPTCHA_FIXTURE = `
<html>
  <body>
    <h1>Access Denied</h1>
    <p>Please complete the captcha to continue.</p>
  </body>
</html>
`;
