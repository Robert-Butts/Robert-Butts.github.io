# Span Chart
# Question: What range of starting salaries do graduates report in each major?
# Put this script and span.csv in the same folder, then in RStudio choose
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

df <- read_csv("span.csv", show_col_types = FALSE) |>
  # sort by the middle of each range, so majors with similar salaries sit together
  mutate(major = fct_reorder(major, (low + high) / 2))

k <- function(x) paste0("$", x / 1000, "K")

p <- ggplot(df, aes(y = major)) +
  geom_linerange(aes(xmin = low, xmax = high), linewidth = 7, color = "#7FD18C") +
  geom_text(aes(x = low, label = k(low)), hjust = 1.25, color = ink, family = font, size = 4) +
  geom_text(aes(x = high, label = k(high)), hjust = -0.25, color = ink, family = font, size = 4) +
  scale_x_continuous(labels = k, limits = c(20000, 106000), breaks = seq(20000, 100000, 20000)) +
  labs(x = "Starting salary", y = NULL,
       caption = "Each bar runs from the lowest to the highest starting salary reported. Sample values.") +
  theme_gallery() +
  theme(panel.grid.major.y = element_blank(), plot.caption = element_text(color = ink, hjust = 0),
        plot.caption.position = "plot")

ggsave("span.png", p, width = 9, height = 6, dpi = 200)
p
