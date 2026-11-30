import type { SupportRequest } from '../shared/types.ts';

function hoursAgoIso(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

export function buildSeedRequests(): SupportRequest[] {
  return [
    // 3 NEW
    {
      publicCode: 'URA-4K8M-9P2X',
      category: 'Equipment',
      description:
        'Two HDMI display adapters at the teacher podium in Physics Lab 204 have loose connectors, causing the overhead screen to flicker during lab demonstrations.',
      room: 'Room 204',
      status: 'NEW',
      moderatorReply: null,
      rejectionReason: null,
      createdAt: hoursAgoIso(3),
      updatedAt: hoursAgoIso(3),
      statusHistory: [
        {
          status: 'NEW',
          timestamp: hoursAgoIso(3),
          note: 'Request submitted by student.',
        },
      ],
    },
    {
      publicCode: 'URA-7N3Q-5R8V',
      category: 'Classroom',
      description:
        'The blackout window roller blind on the south side of Room 312 gets stuck halfway down, making projector slides difficult to read during afternoon lessons.',
      room: 'Room 312',
      status: 'NEW',
      moderatorReply: null,
      rejectionReason: null,
      createdAt: hoursAgoIso(6),
      updatedAt: hoursAgoIso(6),
      statusHistory: [
        {
          status: 'NEW',
          timestamp: hoursAgoIso(6),
          note: 'Request submitted by student.',
        },
      ],
    },
    {
      publicCode: 'URA-2W9Z-6H4C',
      category: 'Idea',
      description:
        'Could we place two quiet reading lamps and an additional power strip near the west study tables in the library for afternoon exam preparation?',
      room: 'School Library',
      status: 'NEW',
      moderatorReply: null,
      rejectionReason: null,
      createdAt: hoursAgoIso(11),
      updatedAt: hoursAgoIso(11),
      statusHistory: [
        {
          status: 'NEW',
          timestamp: hoursAgoIso(11),
          note: 'Request submitted by student.',
        },
      ],
    },

    // 3 IN_PROGRESS
    {
      publicCode: 'URA-8B5D-3T7F',
      category: 'Cafeteria',
      description:
        'The tray return shelf near the main cafeteria exit fills up quickly during the 12:15 lunch shift. Adding a second rolling tray rack would reduce congestion.',
      room: 'Main Cafeteria',
      status: 'IN_PROGRESS',
      moderatorReply:
        'Thank you for flagging this. Facilities and cafeteria coordinators are reviewing space for a second rolling rack during peak lunch hours.',
      rejectionReason: null,
      createdAt: hoursAgoIso(28),
      updatedAt: hoursAgoIso(14),
      statusHistory: [
        {
          status: 'NEW',
          timestamp: hoursAgoIso(28),
          note: 'Request submitted by student.',
        },
        {
          status: 'IN_PROGRESS',
          timestamp: hoursAgoIso(14),
          note: 'Assigned to cafeteria logistics team.',
        },
      ],
    },
    {
      publicCode: 'URA-5J6L-9Y2G',
      category: 'Equipment',
      description:
        'One of the 3D printers in the Makerspace needs a replacement PTFE bowden tube before next week’s STEM prototyping workshop.',
      room: 'Makerspace 108',
      status: 'IN_PROGRESS',
      moderatorReply:
        'Spare tubing has been requested from the technical supply room; maintenance is scheduled for Thursday afternoon.',
      rejectionReason: null,
      createdAt: hoursAgoIso(36),
      updatedAt: hoursAgoIso(18),
      statusHistory: [
        {
          status: 'NEW',
          timestamp: hoursAgoIso(36),
          note: 'Request submitted by student.',
        },
        {
          status: 'IN_PROGRESS',
          timestamp: hoursAgoIso(18),
          note: 'Technical support ordered replacement part.',
        },
      ],
    },
    {
      publicCode: 'URA-9P4S-2M7K',
      category: 'Other',
      description:
        'The indoor bicycle and scooter rack label signs near the east courtyard entrance have faded and would benefit from weatherproof signage.',
      room: 'East Courtyard',
      status: 'IN_PROGRESS',
      moderatorReply:
        'Campus operations has approved updated weatherproof aluminum signage and is preparing the print layout.',
      rejectionReason: null,
      createdAt: hoursAgoIso(48),
      updatedAt: hoursAgoIso(20),
      statusHistory: [
        {
          status: 'NEW',
          timestamp: hoursAgoIso(48),
          note: 'Request submitted by student.',
        },
        {
          status: 'IN_PROGRESS',
          timestamp: hoursAgoIso(20),
          note: 'Signage template sent to print shop.',
        },
      ],
    },

    // 2 RESOLVED
    {
      publicCode: 'URA-3C7V-8N5P',
      category: 'Classroom',
      description:
        'Whiteboard markers and erasers were missing from the supply tray in Mathematics Room 218.',
      room: 'Room 218',
      status: 'RESOLVED',
      moderatorReply:
        'A fresh set of four dry-erase markers and two magnetic erasers has been placed in Room 218.',
      rejectionReason: null,
      createdAt: hoursAgoIso(72),
      updatedAt: hoursAgoIso(24),
      statusHistory: [
        {
          status: 'NEW',
          timestamp: hoursAgoIso(72),
          note: 'Request submitted by student.',
        },
        {
          status: 'IN_PROGRESS',
          timestamp: hoursAgoIso(40),
          note: 'Supply replenishment assigned to floor coordinator.',
        },
        {
          status: 'RESOLVED',
          timestamp: hoursAgoIso(24),
          note: 'Markers and erasers restocked.',
        },
      ],
    },
    {
      publicCode: 'URA-6F2X-4Q9W',
      category: 'Idea',
      description:
        'Add a dedicated lost-and-found water bottle shelf next to the gymnasium entrance so bottles are easy to locate after PE classes.',
      room: 'Gymnasium Lobby',
      status: 'RESOLVED',
      moderatorReply:
        'Great suggestion—a labeled wooden shelf for misplaced bottles has been installed beside the main gym doors.',
      rejectionReason: null,
      createdAt: hoursAgoIso(96),
      updatedAt: hoursAgoIso(30),
      statusHistory: [
        {
          status: 'NEW',
          timestamp: hoursAgoIso(96),
          note: 'Request submitted by student.',
        },
        {
          status: 'IN_PROGRESS',
          timestamp: hoursAgoIso(52),
          note: 'Approved by athletics department.',
        },
        {
          status: 'RESOLVED',
          timestamp: hoursAgoIso(30),
          note: 'Labeled shelf installed in Gymnasium Lobby.',
        },
      ],
    },

    // 2 REJECTED
    {
      publicCode: 'URA-8D4R-7K3M',
      category: 'Cafeteria',
      description:
        'Request to install a self-serve carbonated energy drink vending machine outside the dining hall.',
      room: 'Dining Hall Corridor',
      status: 'REJECTED',
      moderatorReply:
        'Thank you for sharing your idea. While we welcome beverage suggestions, school nutrition standards do not allow caffeinated or high-sugar energy drinks on campus.',
      rejectionReason:
        'Does not comply with NIS school nutrition and student wellness policy prohibiting caffeinated energy drinks.',
      createdAt: hoursAgoIso(110),
      updatedAt: hoursAgoIso(42),
      statusHistory: [
        {
          status: 'NEW',
          timestamp: hoursAgoIso(110),
          note: 'Request submitted by student.',
        },
        {
          status: 'IN_PROGRESS',
          timestamp: hoursAgoIso(64),
          note: 'Reviewed with school health and cafeteria committee.',
        },
        {
          status: 'REJECTED',
          timestamp: hoursAgoIso(42),
          note: 'Declined under campus nutrition guidelines.',
        },
      ],
    },
    {
      publicCode: 'URA-2G9H-5L8J',
      category: 'Other',
      description:
        'Keep the third-floor chemistry preparation storage room unlocked between classes so students can borrow extra glassware independently.',
      room: 'Chemistry Prep 305',
      status: 'REJECTED',
      moderatorReply:
        'Students needing lab equipment outside scheduled periods can ask their chemistry teacher or lab assistant directly.',
      rejectionReason:
        'Safety regulations require chemistry preparation and reagent storage rooms to remain locked unless supervised by staff.',
      createdAt: hoursAgoIso(125),
      updatedAt: hoursAgoIso(50),
      statusHistory: [
        {
          status: 'NEW',
          timestamp: hoursAgoIso(125),
          note: 'Request submitted by student.',
        },
        {
          status: 'IN_PROGRESS',
          timestamp: hoursAgoIso(80),
          note: 'Evaluated with laboratory safety officer.',
        },
        {
          status: 'REJECTED',
          timestamp: hoursAgoIso(50),
          note: 'Declined due to laboratory safety requirements.',
        },
      ],
    },
  ];
}
