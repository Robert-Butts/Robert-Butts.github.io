# Nightingale Rose Chart
# Question: How many students visited the tutoring center in each month of the school year?
# Put this script and rose.csv in the same folder, then in RStudio choose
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

df <- read_csv("rose.csv", show_col_types = FALSE) |>
  mutate(month = fct_inorder(month))   # keep the school-year order from the file

p <- ggplot(df, aes(x = month, y = visits)) +
  geom_col(width = 1, fill = "#F0B95A", color = "#161B23", linewidth = 0.9, alpha = 0.92) +
  # The square root scale makes each wedge's AREA match its number. Without it,
  # a month with twice the visits would look four times as big.
  scale_y_sqrt(breaks = c(250, 500, 1000, 1500), labels = scales::comma) +
  coord_polar(start = -pi / 12) +   # turn the circle so the first month sits at the top
  labs(x = NULL, y = NULL,
       caption = "Wedge area shows visits, so the radius uses a square root scale. Sample values.") +
  theme_gallery() +
  theme(axis.text.x = element_text(size = 14, color = "#E8EDF4"),
        axis.text.y = element_text(size = 11),
        plot.caption = element_text(color = ink, hjust = 0))

ggsave("rose.png", p, width = 9, height = 6, dpi = 200)
p
