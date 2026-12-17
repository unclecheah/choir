##	Project Overview
-	This is a website for a church choir.
-	Screen-capture of the current implementation are in "/choir design" folder
-	database structures are in db-users, db-events, db-roles, db-hymns.
-	current implementation is only for reference; please suggest better solution.
-	project folder will be /choir.

##	Development approach
-	Ask before making changes.
-	Grill me for details.
-	Keep components small and re-usable.
-	Use classes for both PHP and javascript for ease of maintenance.
-	Keep a live MAP.md that maps out the app.
-	Keep development structure as close as possible to deployed structure.

##	Coding conventions
-	prefer async/await over promise chains.
-	use tab for indentations.

##	Technical overview
- package mgt - vite
- frontend - bootstrap, jquery, bootstrap icon
- backend - php, mysql
- shared host
  - frontend deployed to /choir.unclecheah.com
  - backend deployed to /choir
- persistent data in /choir.unclecheah.com/data
  - music/
  - ppt/
- configs in config file(s) should changeable without having to reubuild.

##	General UI guidelines
- theme
  - themes stored in config
  - default dark
  - button to cycle thru themes
- mobile first
- there should be a minimum width to the site.
- all screen/modal changes should fade and not be abrupt.
- prefer rounded rectangle to pill.
- animate icon and field label from field to border.


##	reusable vite components
- background
  - stretched over entire viewport.
  - randomly choose of one several images from a specified directory.
- wait spinner
  - there is an existing spinner (cubeOverlay)
  - please suggest another design
  - dim background
  - show spinner
  - use it everywhere waiting is needed.


##	login modal
- make the login modal standalone and reusable.
- slightly transparent bg.
- allocated space for error field.
- full width login button.
- login with username / email
- optional (configurable in config file)
  - forgot password
  - remember me
  - sign up (how to verify?)

##	main screen
- slightly transparent bg.
- title bar (left)
  - use the logo uc-marble-sm.png
  - date picker (default today)
  - add event (admin user)
- title bar (right)
  - user
  - logout button
- footer
  - copyright

##	main body (bootstrap accordion)
- accordion header
  - liturgical colour bar
  - event title
  - date & time
- accordion body
  - roles (role, person)
    - 2 column for wide screen, stack for narrow screen
  - hymns (3 columns)
    - Type
    - Title (linked to pdf, greyed out otherwise)
    - Media
      - links
      - recordings (general, D, S, S1, S2, A, A1, A2, T, T1, T2, B, B1, B2)
  - Vocal / Musician Scores (if combined)
  - PPT link (pick by date - CTK yyyymmdd Year A...)
  - Combine hymns, Edit, Delete buttons (admin user)

- read from database when new event is clicked

##	Add / Edit event modal
- event title
- date and time (dd Mmm yyyy hh:mm:ss)
- note
- google calendar id (display only)
  - refer to /choir design/gcal for implementation
- roles
  - drag grip for re-ordering
  - role, person
- hymns
  - drag grip for re-ordering
  - hymn type
    - from a list read from config
    - user can overwrite with other text
  - hymn (selection list but free to type)
    - a file list read from a directory
    - user can overwrite with other text
- add / update changes
  - remove all data corresponding to the event from db
  - re-insert all event details to db
  - update corresponding google calendar event

##	Delete event modal
- confirm deletion popup
- remove all data correnponding to the event from db
- remove corresponding google calendar event

##	Combine hymns
- Vocals / Musician radio button
- default hymn (configurable) + all hymns for the event
- drag grip for re-ordering
- open a modal similar to edit modal (only hymns), allow editing
- combine into eventid.V.pdf or eventid.M.pdf (for vocals / Musician respectively)
- create a button each to open these files (if they exist) in another tab
- some PDF may be of a higher version than 1.4 (which includes /ObjStm); that will not work with FPDI library. What is your suggestion?
- refer to /choir design/pdf as reference (files.php has a combine() and a getCombined() functions).

##	link to PPT
- filename format CTK yyyymmdd Title.eventid.pptx
- if PPT exists (based on eventid), create a button to link to it

##	Hymn
- Hymns include scores and media
  - scores are pdf files
  - media are either recording(s) or a a file containing a link to the recording
  - both scores and media are divided into books
  - a score may have one or more corresponding media
    - a media may have parts attached
      - a part may be some combination of D, S, A, T, B (for descant, soprano, alto, tenor, bass)
      - there might be a need to add S1, S2, A1, A2, ... for further subdivision
      - a score "scores/hymns/abc.pdf" may have the following corresponding media (in this case, hymns is the book)
        - media/hymns/abc.mp3, media/hymns/abc.ma4  <--  for all voices
        - media/hymns/abc.S.mp3  <--  soprano
        - media/hymns/abc.SA.mp3  <--  soprano & alto
        - media/hymns/abc.link
      - if there are multiple parts to a hymn, the UI should arrange the parts in the order of D, S, A, T, B
