# Height Map
# Question: Which parts of the state use the most electricity?
# Put this script and height.csv in the same folder, then in RStudio choose
# Session > Set Working Directory > To Source File Location.

library(tidyverse)

# ---- Gallery look: dark background, soft gray text ----
font <- "IBM Plex Sans"   # use "sans" if IBM Plex Sans is not installed
ink  <- "#8B97A7"

theme_gallery <- function() {
  theme_minimal(base_size = 16, base_family = font) +
    theme(
      plot.background  = element_rect(fill = "#161B23", color = NA),
      panel.grid       = element_line(color = "#222A34"),
      panel.grid.minor = element_blank(),
      text             = element_text(color = ink),
      axis.text        = element_text(color = ink),
      legend.position  = "top",
      legend.title     = element_blank(),
      plot.margin      = margin(24, 28, 18, 18)
    )
}

df <- read_csv("height.csv", show_col_types = FALSE)

# Each row is one square of land, three miles on a side. The map is drawn as if you
# stand south of the state and look down at an angle, so every square becomes a column.
size  <- 3      # miles on each side of a square
tilt  <- 0.62   # 1 looks straight down; smaller numbers lean the map back
scale <- 0.043  # miles of column height for each megawatt hour
sun   <- 0.62   # how fast a shadow drops for each mile it travels east

columns <- df |>
  mutate(height = megawatt_hours * scale) |>
  arrange(east_miles) |>
  # The sun sits in the west. Walking east along each row, the shadow left by
  # the columns behind sinks a little at every step.
  mutate(shade = head(accumulate(height, \(shadow, h) max(shadow, h) - size * sun, .init = 0), -1) |>
           pmax(0) |> pmin(height),
         .by = north_miles) |>
  mutate(left = east_miles, right = east_miles + size,
         floor = north_miles * tilt, depth = size * tilt)

# Shadows that fall on the ground, then each column: its shaded front, its sunny front, its top
ground <- columns |> transmute(left = right, right = right + height / sun, bottom = floor, top = floor + depth)
faces  <- bind_rows(
  columns |> mutate(part = "1 shaded front", bottom = floor,          top = floor + shade),
  columns |> mutate(part = "2 sunny front",  bottom = floor + shade,  top = floor + height),
  columns |> mutate(part = "3 top",          bottom = floor + height, top = floor + height + depth)
) |>
  mutate(lit = case_when(part == "1 shaded front" ~ 0.42,
                         part == "2 sunny front"  ~ 0.74,
                         shade >= height          ~ 0.58,   # a top that sits in shadow
                         TRUE                     ~ 1)) |>
  arrange(desc(north_miles), part)            # far rows first, so near columns cover them

# Color repeats the height, from deep green to pale yellow, then each face is darkened by its light
ramp  <- colorRamp(c("#3C5A33", "#7FA343", "#C1E069", "#F8FFD9"))
level <- \(x) sqrt(x / max(df$megawatt_hours))
faces <- faces |> mutate(fill = rgb(ramp(level(megawatt_hours)) * lit, maxColorValue = 255))

# Names for the tallest places
places <- tribble(~place,       ~east, ~north,
                  "Columbus",     107,    104,
                  "Cleveland",    159,    212,
                  "Cincinnati",    39,     38,
                  "Toledo",        62,    213)
places <- places |>
  mutate(value = pmap_dbl(list(east, north), \(e, n)
           max(df$megawatt_hours[abs(df$east_miles - e) < 9 & abs(df$north_miles - n) < 9])),
         y = north * tilt + value * scale + 7)

# The key: three columns drawn at the same scale as the map
key <- tibble(value = c(500, 1000, 2000), left = c(250, 273, 296))

p <- ggplot() +
  geom_rect(data = ground, aes(xmin = left, xmax = right, ymin = bottom, ymax = top), fill = "#0C1016") +
  geom_rect(data = faces, aes(xmin = left, xmax = right, ymin = bottom, ymax = top, fill = fill)) +
  geom_text(data = places, aes(x = east, y = y, label = place), color = "#E8EDF4", family = font, size = 4) +
  geom_rect(data = key, aes(xmin = left, xmax = left + size, ymin = 20, ymax = 20 + value * scale),
            fill = rgb(ramp(level(key$value)) * 0.74, maxColorValue = 255)) +
  geom_text(data = key, aes(x = left + size / 2, y = 14, label = scales::comma(value)),
            color = ink, family = font, size = 3.4) +
  annotate("text", x = 274.5, y = 1, label = "Megawatt hours\nper day", color = ink,
           family = font, size = 3.6, lineheight = 0.95) +
  scale_fill_identity() +
  coord_fixed(clip = "off") +
  labs(x = NULL, y = NULL,
       caption = "Each column is a square of land three miles wide. Taller means more electricity. Sample values.") +
  theme_gallery() +
  theme(panel.grid = element_blank(), axis.text = element_blank(),
        plot.caption = element_text(color = ink, hjust = 0))

ggsave("height.png", p, width = 9, height = 6, dpi = 200)
p
