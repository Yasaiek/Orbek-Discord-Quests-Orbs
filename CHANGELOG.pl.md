# Lista zmian

Polskie opisy ostatnich wersji (okno „Co nowego” w Orbku). Pełna lista: CHANGELOG.md.

## 0.7.6
- ✨ **Ułóż kafelki po swojemu.** Przycisk „Edytuj” nad kafelkami na stronie Zadania działa jak w Loorku: przeciągasz je w nowe miejsce, zmieniasz szerokość, usuwasz i dodajesz z powrotem. „Przywróć domyślny układ” cofa wszystko.
- ⚡ **Niższe kafelki.** Wykresy CPU i RAM są teraz obok liczby, więc cały rząd jest o około jedną trzecią niższy, a na ekranie mieści się więcej zadań.
- 🔧 **Odbieranie nie wyrzuca już z gry (Discord Phoenix).** Gdy grasz, a Discord chce captchy, Orbek czeka. Stronę zadań otwiera i „Odbierz nagrodę” klika dopiero, gdy sam przejdziesz do Discorda albo do Orbka.
- 🔧 **Okienka znikają same.** Okienko z nagrodami zamyka się po około 20 sekundach używania Discorda, najpóźniej po 2 minutach, tak jak po kliknięciu „Później”.
- ⚡ **Krótsze przerwy między nagrodami.** Następna rusza 1–1,5 s po captchy (było 5–8 s). Orbek próbuje też każdą nagrodę najpierw odebrać bez captchy, ale o tym, czy ona wyskoczy, decyduje Discord. Po aktualizacji Orbka kliknij w panelu „Zaktualizuj plugin”.

## 0.7.5
- 🔧 **Game Variety zostaje na Twoim celu.** Game Time po każdej przerwie losował nową grę, a Discord każdą z nich dopisywał do Game Variety, więc odznaka rosła dalej mimo osiągniętego celu. Teraz Game Time działa zawsze na tej samej grze, już policzonej, także po ponownym uruchomieniu. Gier, które Discord już policzył, nie da się cofnąć.
- 🔧 **Żadnej partii za dużo.** Gdy do Orbka nie dotarł raport o zgłoszonych grach, mógł poprosić o jedną partię więcej. Teraz plugin powtarza taki raport. Po aktualizacji Orbka kliknij w panelu „Zaktualizuj plugin”.

## 0.7.4
- ✨ **Orbek sam klika „Odbierz nagrodę” w Discord Phoenix.** Gdy Discord chce captchy, Orbek znajduje nagrodę na stronie zadań, przewija do niej i naciska przycisk. Tobie zostaje tylko captcha. Mysz i klawiatura są cały czas wolne.
- 🔧 **Okno nagrody samo się zamyka.** Po odebraniu okno Discorda z Orbami zostawało otwarte i zasłaniało następną nagrodę. Teraz Orbek je zamyka i idzie dalej. Jeśli lubisz popatrzeć na nagrody, wyłącz „Zamykaj okno nagrody od razu”: wtedy zniknie dopiero przed następną.
- 🔧 **Druga próba przy odmowie.** Gdy Discord odmówi nagrody z błędem, na przykład „Nieznana wiadomość”, Orbek próbuje jeszcze raz przyciskiem na stronie zadań. Po aktualizacji Orbka kliknij w panelu „Zaktualizuj plugin”, a Phoenix sam uruchomi się ponownie.

## 0.7.3
- ✨ **Captcha nie przerywa już odbierania w Discord Phoenix.** Gdy Discord chce captchy, Orbek otwiera stronę zadań, a małe okienko mówi, którą nagrodę odebrać. Klikasz tam „Odbierz nagrodę” i rozwiązujesz captchę, a Orbek widzi, że nagroda wpadła, i sam odbiera resztę. Przy następnej captchy znowu na Ciebie czeka.
- ⚡ **Pomiń albo zatrzymaj.** W tym samym okienku pominiesz nagrodę albo zakończysz odbieranie. Gdy Cię nie ma, Orbek czeka 10 minut i zostawia nagrody na później. Po aktualizacji Orbka kliknij w panelu „Zaktualizuj plugin”, a Phoenix sam uruchomi się ponownie.

## 0.7.2
- 🔧 **Okno aktualizacji już się nie zacina.** Po aktualizacji otwarte okno Orbka potrafiło na zawsze zostać na „Pobieranie… 0.1 MB”, choć nowa wersja już działała. Teraz samo przechodzi na nową wersję.

## 0.7.1
- ✨ **Okienko Orbka w Discord Phoenix.** Nagrody czekające na odebranie pokazują się w małym okienku w prawym górnym rogu, z przyciskami „Odbierz wszystko” i „Później”, tak jak w Discordzie z Vencordem. Działa według tych samych ustawień, mówi w języku Orbka i zostaje tam, gdzie je przeciągniesz.
- 🔧 **Koniec z kartą zadań Discorda w Phoenixie.** Gdy włączone jest „Okienko Orbka zamiast paska zadań Discorda”, karta nad Twoim kontem znika, także przy ukończonym zadaniu. Znika tylko na tym komputerze, a strona zadań działa jak dotąd. Po aktualizacji Orbka kliknij w panelu „Zaktualizuj plugin”, a Phoenix sam uruchomi się ponownie.

## 0.7.0
- 🚀 **Napisany od nowa w Ruście.** Orbek wygląda i działa tak samo, ale plik programu jest 3 razy mniejszy, a czekając przy zegarze, zajmuje mniej pamięci.
- 🛡️ **Odporniejsze ustawienia.** Jeśli jedno zapisane ustawienie się uszkodzi, tylko ono wraca do domyślnego, a reszta zostaje po Twojemu.

## 0.6.11
- 🔧 **Gotowe na Sunbirda 0.8.7.** Nowsze wersje Discorda trzymają pluginy Discord Phoenix w nowym folderze (Discord-PhoenixData). Orbek go znajduje, więc plugin instaluje się we właściwym miejscu i nie traci połączenia z aplikacją.
- 🔧 **Usunięty znaczy usunięty.** Usunięcie Orbka z Phoenixa czyści też stare foldery odłożone przez Discorda, więc Sunbird nie przywróci pluginu.

## 0.6.10
- ✨ **Mikołaj leci za kursorem.** Sanie z trzema reniferami (i Orbkiem w worku) latają w panelu za kursorem i sypią złotymi gwiazdkami, a kliknięcie sypie iskrami. W grudniu włączają się same; wyłączysz je albo włączysz o każdej porze roku w Ustawienia → Motywy i klimat.

## 0.6.9
- ✨ **Okienko w zasobniku.** Prawy klik na ikonce przy zegarze otwiera własne okno Orbka: zadania w toku z obrazkami i postępem na żywo, co będzie następne, Twoje Orby i ile jest jeszcze do zdobycia.
- ✨ **Odbieranie z zasobnika.** Nagrody czekające w Discordzie są na górze tego okienka, a jedno kliknięcie je odbiera.
- ✨ **Przełączniki pod ręką.** Automatyczne zadania, odznaki, status Discorda i przypomnienia włączysz i wyłączysz w zasobniku. Na automatyczne zadania trzeba najpierw zgodzić się w panelu.
- ⚡ **Czytelne „Co nowego”.** Każda zmiana ma ikonkę (nowe, ulepszone, naprawione), krótki tytuł i opis pod spodem. Otworzysz to też w Ustawienia → Aktualizacje.
- 🔧 **Powiadomienia znów się pokazują.** Windows odrzucał przypomnienie o nagrodzie, która zaraz przepadnie, przez błędne pole w danych.
- 🔧 **„Zatrzymaj wszystko” w zasobniku naprawdę zatrzymuje.** Automat potrafił od razu ruszyć z tymi samymi zadaniami; teraz zostawia je na 3 godziny, tak jak przycisk w panelu.

## 0.6.8
- ⚡ **Lżejsza strona zadań Discorda.** Discord odtwarza naraz filmy ze wszystkich kart, także tych poza ekranem. Plugin zatrzymuje niewidoczne i wznawia je, gdy do nich przewiniesz.

## 0.6.7
- ✨ **Okno czekania, gdy Discord nie chce wydać nagrody.** Przy błędzie nagrody (403, kod 10008) Orbek wczytuje listę zadań od nowa i próbuje jeszcze raz. Jeśli Discord dalej odmawia, okno pokazuje 10 minut odliczania, „Odśwież Discorda”, a potem odbiór; reszta nagród idzie dalej.
- 🔧 **Strona zadań Discorda już nie laguje.** Plugin nie przeszukuje całej strony co kilka sekund.

## 0.6.6
- ⚡ **Dziennik mówi, czemu odbiór się nie udał.** Podaje odpowiedź Discorda, raz na nagrodę i rundę.
- 🔧 **Dziennik nie zapycha się wpisami o odznakach.** Przy dwóch otwartych Discordach ta sama linia wracała co dwie sekundy.

## 0.6.5
- ⚡ **Dekoracje na Twoim awatarze w małym oknie.** Wcześniej był tam pusty kwadrat.
- 🔧 **„Co nowego” nie pokazuje się dwa razy.** Małe okno nie wiedziało, że widziałeś to już w panelu.

## 0.6.4
- ⚡ **Jedno okno naraz.** Małe okno wchodzi w miejsce panelu, a przycisk „Pełne okno” przywraca panel.
- 🔧 **Małe okno znów pokazuje zadania.** Stary styl rozciągał obrazek Orbów na całe okno.
- 🔧 **Wąski panel.** Zakładki zadań się zawijają, zamiast uciekać poza okno.

## 0.6.3
- ⚡ **Odznaki wyglądają jak w Discordzie.** Karta pokazuje Twój poziom z obrazkiem i nazwami z Discorda w Twoim języku oraz pasek do następnego; niżej są kafelki poziomów, zdobyte w kolorze.
- 🔧 **Discord wraca na wierzch po aktualizacji pluginu.** Wcześniej startował schowany w zasobniku.

## 0.6.2
- ⚡ **Jedno okno aktualizacji pluginu zamiast dwóch.** Orbek pyta tylko o Discorda, którego używasz, a gdy trzeba, aktualizuje oba pluginy naraz.
- ⚡ **Kiedy widać odznaki.** Strona odznak mówi, że Discord odświeża je na profilu dopiero po 24–48 godzinach.
- 🔧 **Odznaki czytane w każdym języku.** Wcześniej poza angielskim działał tylko „Streaming”.

## 0.6.1
- ⚡ **Odznaki pokazują prawdziwy stan konta.** Godziny i gry są z okna odznak Discorda, razem z tym, co Orbek dołożył później. W Discord Phoenix nie da się odczytać tego okna, więc tam liczy się tylko część Orbka.
- ⚡ **Każda odznaka mówi, co robi.** W co teraz gra, że cel jest osiągnięty albo dlaczego czeka.

## 0.6.0
- ✨ **Zakładka Odznaki.** Odznaki Discorda za różne gry i za czas gry, domyślnie wyłączone i z ostrzeżeniem: to łamie regulamin Discorda i może kosztować odznaki, nagrody albo konto. Zadania zawsze mają pierwszeństwo.
- ✨ **Różne gry.** Gry, które Discord rozpoznaje, są zgłaszane jako zagrane, po 20 naraz, do poziomu, który klikniesz.
- ✨ **Czas gry.** Jedna gra pokazuje się jako włączona i liczy się w czasie rzeczywistym, do wybranego poziomu. Streamowania Orbek nie robi, bo Discord liczy tylko prawdziwy stream, który ktoś ogląda.
- ✨ **Podziękowania dla BadgeFarmera.** Pomysł i badania są autorstwa rico (aboveproof) – github.com/aboveproof/BadgeFarmer; Orbek ma własny kod na tej samej zasadzie.
