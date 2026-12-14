import { gql } from '@apollo/client';

export const ME = gql`
  query Me {
    me {
      _id username name email phone role avatar companyCode companyName
      notificationPrefs { newBooking paymentReceived batchFull cancelation lowSeats marketing }
      createdAt
    }
  }
`;

export const GET_DASHBOARD = gql`
  query GetDashboard {
    getDashboard {
      kpis {
        totalBookings revenue activeTreks totalChats
        bookingsChange revenueChange treksChange
        conversionRate conversionChange
      }
      revenueByMonth { month revenue }
      bookingsByRegion { name value color }
      recentActivity { id type message time status }
      alerts { id type title message priority }
    }
  }
`;

export const GET_BOOKINGS = gql`
  query GetBookings($status: String) {
    getBookings(status: $status) {
      _id txnid trek trekName departureId cityName
      name email phone peopleCount
      amount paidAmount pendingAmount status
      paymentType paymentLink balanceReminderSentAt balanceTxnid
      packageBreakdown { packageName pricePerPerson count subtotal }
      createdAt
    }
  }
`;

export const GET_BOOKING = gql`
  query GetBooking($id: ID!) {
    getBooking(id: $id) {
      _id txnid trek trekName departureId cityName
      name email phone peopleCount
      amount paidAmount pendingAmount status
      paymentType paymentLink balanceReminderSentAt balanceTxnid
      packageBreakdown { packageName pricePerPerson count subtotal }
      createdAt
    }
  }
`;

export const GET_TREKS = gql`
  query GetTreks($isActive: Boolean) {
    getTreks(isActive: $isActive) {
      _id name shortName description difficulty duration price startFrom
      image images location altitude bestSeason isActive
      seatsTotal seatsAvailable departureCount totalDepartureSeats
      createdAt
    }
  }
`;

export const GET_DEPARTURES = gql`
  query GetDepartures($trekId: ID, $cityId: ID, $status: String) {
    getDepartures(trekId: $trekId, cityId: $cityId, status: $status) {
      _id uniqueId trekId trekName cityName
      startDate endDate duration nights days
      price capacity booked status
      imageUrl meetingPoint transport
      guideId guideName
      packages { name price inclusions }
      acceptPartialPayment partialPaymentAmount
      createdAt
    }
  }
`;

export const GET_DEPARTURE = gql`
  query GetDeparture($id: ID!) {
    getDeparture(id: $id) {
      _id uniqueId departureCode trekId trekName cityName cityId
      startDate endDate duration nights days price capacity booked
      itinerary thingsToCarry contact meetingPoint transport
      imageUrl brochureUrl whatsappGroupInviteLink whatsappGroupName
      guideId guideName status
      packages { name price inclusions }
      acceptPartialPayment partialPaymentAmount
      acceptsCoupons maxDiscountPerPerson
      boardingPointIds
      cityPickups { cityId cityName boardingPoints { _id name } }
    }
  }
`;

export const GET_PARTICIPANTS_BY_DEPARTURE = gql`
  query GetParticipantsByDeparture($departureId: ID!) {
    getParticipantsByDeparture(departureId: $departureId) {
      bookingId txnid phone peopleCount
      amount paidAmount pendingAmount refundDue status createdAt
      participants {
        _id name phone boardingPointId boardingPointName
        bloodGroup weight createdAt
      }
    }
  }
`;

export const GET_CUSTOMERS = gql`
  query GetCustomers($search: String) {
    getCustomers(search: $search) {
      _id name email phone city
      totalTreks ltv tags joinDate createdAt
    }
  }
`;

export const GET_CUSTOMER = gql`
  query GetCustomer($id: ID!) {
    getCustomer(id: $id) {
      _id name email phone city totalTreks ltv tags joinDate createdAt
    }
  }
`;

/* ── Referrals ────────────────────────────────────── */
export const GET_REFERRALS = gql`
  query GetReferrals {
    getReferrals {
      _id referrerPhone code discountAmount totalUses maxUses active
      usedBy { phone bookingId usedAt }
      createdAt
    }
  }
`;
export const GET_REFERRAL_SETTINGS = gql`
  query GetReferralSettings {
    getReferralSettings { enabled discountAmount maxUsesPerCode }
  }
`;

export const GET_CHATS = gql`
  query GetChats {
    getChats {
      phone name lastMessage lastMessageTime messageCount
      source step aiEnabled assignedGuideId assignedGuideName
      leadStatus followUpAt lastRepliedAt lastInboundAt leadNote
    }
  }
`;

export const GET_MESSAGES = gql`
  query GetMessages($phone: String!, $limit: Int, $before: String) {
    getMessages(phone: $phone, limit: $limit, before: $before) {
      messages {
        _id phone direction message messageType raw waMessageId
        mediaUrl mediaType fileName
        deliveryStatus deliveryFailureReason createdAt updatedAt
      }
      hasMore
    }
  }
`;

export const GET_CONVERSATION_LOGS = gql`
  query GetConversationLogs($phone: String!) {
    getConversationLogs(phone: $phone) {
      id phone action performedByName guideName note createdAt
    }
  }
`;

export const GET_NOTIFICATIONS = gql`
  query GetNotifications {
    getNotifications { _id title message type read createdAt }
  }
`;

export const GET_UNREAD_NOTIFICATION_COUNT = gql`
  query GetUnreadNotificationCount { getUnreadNotificationCount }
`;

export const GET_COMPANY_PROFILE = gql`
  query GetCompanyProfile {
    getCompanyProfile {
      _id companyName tagline logoUrl signatureUrl
      establishedYear registrationNumber gstNumber panNumber
      email phone altPhone businessWhatsappNumber website
      addressLine1 addressLine2 city state country pincode
      bankName accountNumber ifscCode branchName accountHolderName
      pdfFooterText termsAndConditions cancellationPolicy aboutUs
      themeColor primaryColor secondaryColor
    }
  }
`;

export const GET_TREK = gql`
  query GetTrek($id: ID!) {
    getTrek(id: $id) {
      _id name shortName description difficulty duration price startFrom
      image images location altitude bestSeason isActive
      itinerary thingsToCarry contact trekCode
      seatsTotal seatsAvailable departureCount totalDepartureSeats
      createdAt
    }
  }
`;

/* ── Guides ───────────────────────────────────────── */
export const GET_GUIDES = gql`
  query GetGuides {
    getGuides {
      _id name phone experience certifications rating treksLed avatar
    }
  }
`;

/* ── Contact inquiries (website leads) ────────────── */
export const GET_CONTACT_INQUIRIES = gql`
  query GetContactInquiries($status: String, $search: String) {
    getContactInquiries(status: $status, search: $search) {
      _id name email phone message status createdAt updatedAt
    }
  }
`;

/* ── Follow-up rules ──────────────────────────────── */
export const GET_FOLLOW_UP_RULES = gql`
  query GetFollowUpRules {
    getFollowUpRules {
      _id name condition delayHours message enabled createdAt updatedAt
    }
  }
`;

/* ── Integrations ─────────────────────────────────── */
export const LIST_INTEGRATIONS = gql`
  query ListIntegrations {
    listIntegrations {
      _id provider enabled meta hasCredentials maskedCredentials updatedAt
    }
  }
`;
export const LIST_SUPPORTED_INTEGRATIONS = gql`
  query ListSupportedIntegrations {
    listSupportedIntegrations {
      name displayName description
      requiredFields { key label type required secret placeholder }
      metaFields { key label type required secret placeholder }
    }
  }
`;
export const LIST_PAYMENT_GATEWAYS = gql`
  query ListPaymentGateways {
    listPaymentGateways {
      _id provider enabled isDefault env maskedCredentials updatedAt
    }
  }
`;

/* ── Traffic / analytics ──────────────────────────── */
export const GET_TRAFFIC_OVERVIEW = gql`
  query GetTrafficOverview($days: Int) {
    getTrafficOverview(days: $days) {
      totalVisits trekPageVisits depPageVisits
      trend { date visits }
      treks { trekId trekName totalVisits }
    }
  }
`;

/* ── Campaigns (ad-spend tracking) ────────────────── */
export const GET_CAMPAIGNS = gql`
  query GetCampaigns($status: String) {
    getCampaigns(status: $status) {
      _id name platform spend leads conversions cpl roas
      status startDate endDate createdAt
    }
  }
`;

/* ── Finance ──────────────────────────────────────── */
export const GET_INVOICES = gql`
  query GetInvoices {
    getInvoices {
      _id bookingId customerName date amount status dueDate createdAt
    }
  }
`;
export const GET_PAYMENTS = gql`
  query GetPayments {
    getPayments {
      _id invoiceId customerName date amount method reference createdAt
    }
  }
`;
export const GET_REFUNDS = gql`
  query GetRefunds {
    getRefunds {
      _id bookingId customerName date amount reason status method createdAt
    }
  }
`;

/* ── Cities & boarding points ─────────────────────── */
export const GET_CITIES = gql`
  query GetCities($isActive: Boolean) {
    getCities(isActive: $isActive) {
      _id name state isActive sortOrder
    }
  }
`;

export const GET_BOARDING_POINTS = gql`
  query GetBoardingPoints($cityId: ID) {
    getBoardingPoints(cityId: $cityId) {
      _id cityId name googleMapLink latitude longitude isActive sortOrder
    }
  }
`;

/* ── Coupons ──────────────────────────────────────── */
export const GET_COUPONS = gql`
  query GetCoupons {
    getCoupons {
      _id code description discountType discountValue
      minPeople maxUses usedCount validFrom validTo
      isActive createdAt updatedAt
    }
  }
`;

export const MANUAL_PAYMENTS = gql`
  query ManualPayments($state: String, $limit: Int, $offset: Int) {
    manualPayments(state: $state, limit: $limit, offset: $offset) {
      total
      pendingCount
      items {
        bookingId
        txnid
        state
        amountExpected
        amountClaimed
        utr
        screenshotUrl
        submittedAt
        submitCount
        reviewedAt
        reviewedByName
        reviewNote
        customerName
        phone
        email
        trekName
        departureId
        departureDate
        peopleCount
        bookingAmount
        paidAmount
        pendingAmount
        bookingStatus
        paymentType
        seatsAvailable
        createdAt
      }
    }
  }
`;
